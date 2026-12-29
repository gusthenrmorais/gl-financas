// Conversa do robô no grupo de finanças do WhatsApp. Funções puras (testadas em robo.test.ts).
// Uma pergunta por vez: 1) que nome coloco?  2) qual categoria? (lista numerada, sempre a mesma numeração)
import type { Categoria, Estado } from "./tipos";
import { reais } from "./formato";
import { norm, temInformacao, type Mov, type Sugestao } from "./conciliacao";

export type Etapa = "nome" | "categoria";

export interface ItemLista {
  n: number;
  id: string;
  nome: string;
}

/** Categorias numeradas (ordem alfabética, só as ativas do tipo). A numeração não muda entre perguntas. */
export function listaCategorias(estado: Pick<Estado, "categorias">, receita: boolean): ItemLista[] {
  const tipo = receita ? "receita" : "despesa";
  const ativas = estado.categorias.filter((c) => !c.arquivada && c.tipo === tipo);
  const nomeCompleto = (c: Categoria) => {
    const pai = c.paiId ? ativas.find((p) => p.id === c.paiId) : undefined;
    return pai ? `${pai.nome} › ${c.nome}` : c.nome;
  };
  return ativas
    .map((c) => ({ id: c.id, nome: nomeCompleto(c) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }))
    .map((c, i) => ({ n: i + 1, ...c }));
}

const TITULO: Record<string, string> = {
  pix: "⚡ *Pix enviado*",
  debito: "💳 *Compra no débito*",
  credito: "💳 *Compra no crédito*",
  boleto: "🧾 *Boleto pago*",
  ted: "🏦 *Transferência enviada*",
  outro: "🏦 *Saída da conta*",
};

export const ehReceita = (m: Pick<Mov, "valor" | "tipoConta">) => m.valor > 0 && m.tipoConta === "BANK";

export function textoPergunta(m: Mov, s: Sugestao, nomeConta: string, faltam: number): string {
  const agora = m.id.startsWith("sms:") ? "🔔 *Acabou de passar* · " : "";
  const titulo0 = ehReceita(m) ? (m.meio === "pix" ? "💰 *Pix recebido*" : "💰 *Entrou dinheiro*") : TITULO[m.meio] ?? TITULO.outro;
  const linhas = [
    `${agora}${titulo0} · *${reais(Math.abs(m.valor))}*`,
    `📍 ${m.contraparte || m.descricao}`,
    `🗓 ${m.data.slice(8, 10)}/${m.data.slice(5, 7)} · ${nomeConta}${m.cartaoFinal ? ` (final ${m.cartaoFinal})` : ""}`,
  ];
  if (m.parcela && m.totalParcelas)
    linhas.push(`🔁 Parcela ${m.parcela} de ${m.totalParcelas} (total ${reais(Math.abs(m.valor) * m.totalParcelas)})`);
  if (m.contraparte && temInformacao(m.descricao) && norm(m.contraparte) !== norm(m.descricao)) linhas.push(`🏷 No extrato: ${m.descricao}`);
  linhas.push(
    "",
    "*Que nome eu coloco?*",
    `👉 *1* = ${s.nome}`,
    "✍️ ou escreva o nome certo",
    "❓ *não sei* = guardar pra identificar depois",
    "*0* = não lançar",
  );
  if (faltam > 0) linhas.push("", `_Depois dessa ainda faltam ${faltam}._`);
  return linhas.join("\n");
}

export function textoCategoria(nome: string, lista: ItemLista[], sugestaoId?: string): string {
  const sug = lista.find((c) => c.id === sugestaoId);
  return [
    `Nome: *${nome}* ✅`,
    "",
    "*Qual a categoria?* Responda o número:",
    ...lista.map((c) => `${c.n} ${c.nome}`),
    "",
    sug ? `💡 Acho que é *${sug.n} ${sug.nome}*: responda *ok* pra usar.` : "",
    "✍️ Pra trocar o nome, escreva o nome novo.",
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n")
    .trim();
}

export function textoLancado(nome: string, valor: number, categoria: string | undefined, contraparte: string, aprendeu: boolean, faltam: number): string {
  const l = [`✅ Lançado: *${nome}* · ${reais(Math.abs(valor))}${categoria ? ` · ${categoria}` : ""}`];
  if (aprendeu) l.push(`🧠 Da próxima vez que vier *${contraparte}*, eu lanço sozinho assim.`);
  if (faltam > 0) l.push(`_Faltam ${faltam}._`);
  return l.join("\n");
}

export function textoAutomatico(itens: { nome: string; valor: number; categoria?: string }[]): string {
  return [
    `🤖 Lancei sozinho (${itens.length}):`,
    ...itens.map((i) => `• ${i.nome} · ${reais(Math.abs(i.valor))}${i.categoria ? ` (${i.categoria})` : ""}`),
    "",
    "_Errou algum? Corrija no app, em Transações._",
  ].join("\n");
}

export type Resposta =
  | { tipo: "aceitar" } // usa a sugestão (nome ou categoria)
  | { tipo: "nome"; nome: string } // nome digitado
  | { tipo: "categoria"; id: string }
  | { tipo: "ignorar" }
  | { tipo: "pular" }
  | { tipo: "naoSei" }
  | { tipo: "invalido" };

const SIM = /^(1|ok|okay|sim|s|pode|isso|isso mesmo|certo|confirmo|confirma|pode ser|beleza|blz|👍|✅)[.!]*$/i;
const NAO_LANCAR = /^(0|ignorar|ignora|nao lancar|não lançar|nao lanca|não lança)[.!]*$/i;

export function interpretar(etapa: Etapa, texto: string, lista: ItemLista[]): Resposta {
  const t = texto.trim().replace(/\s+/g, " ");
  if (!t) return { tipo: "invalido" };
  if (/^pular[.!]*$/i.test(t)) return { tipo: "pular" };
  if (/^(n[aã]o sei|nao lembro|não lembro|sei la|sei lá|\?+|❓)[.!?]*$/i.test(t)) return { tipo: "naoSei" };
  if (NAO_LANCAR.test(t)) return { tipo: "ignorar" };
  if (etapa === "nome") {
    if (SIM.test(t)) return { tipo: "aceitar" };
    if (t.length > 60 || /^\d+$/.test(t)) return { tipo: "invalido" };
    return { tipo: "nome", nome: t.charAt(0).toUpperCase() + t.slice(1) };
  }
  const num = t.match(/^(\d{1,3})[.)]?$/);
  if (num) {
    const c = lista.find((x) => x.n === Number(num[1]));
    return c ? { tipo: "categoria", id: c.id } : { tipo: "invalido" };
  }
  if (/^(ok|okay|sim|pode|isso|certo|👍|✅)[.!]*$/i.test(t)) return { tipo: "aceitar" };
  const porNome = lista.find((c) => norm(c.nome) === norm(t) || norm(c.nome.split(" › ").pop()!) === norm(t));
  if (porNome) return { tipo: "categoria", id: porNome.id };
  if (t.length > 60) return { tipo: "invalido" };
  return { tipo: "nome", nome: t.charAt(0).toUpperCase() + t.slice(1) };
}

export function textoLembrete(faltam: number, aIdentificar: number): string {
  const l = ["🌙 *Fechando o dia*"];
  if (faltam) l.push(`Faltam *${faltam}* movimentações pra nomear. Vou repetir a pergunta aqui embaixo 👇`);
  if (aIdentificar) l.push(`❓ ${aIdentificar} ${aIdentificar === 1 ? "está" : "estão"} em *A identificar*: dá uma olhada no app quando puder (Banco e WhatsApp).`);
  return l.join("\n");
}

export interface LinhaFechamento {
  conta: string;
  banco: number | null;
  app: number;
  cartao: boolean;
}

export function textoFechamento(linhas: LinhaFechamento[], faltam: number, aIdentificar: number, soNoApp: { nome: string; valor: number; data: string }[]): string {
  const l = ["📊 *Fechamento da semana*", ""];
  let tudoBate = true;
  for (const x of linhas) {
    if (x.banco == null) continue;
    const dif = x.banco - x.app;
    if (dif !== 0) tudoBate = false;
    l.push(`*${x.conta}*${x.cartao ? " (fatura aberta)" : ""}`);
    l.push(`Banco ${reais(x.banco)} · App ${reais(x.app)} · ${dif === 0 ? "✅ bate" : `⚠️ diferença ${reais(dif)}`}`);
  }
  l.push("");
  if (tudoBate && !faltam && !aIdentificar) l.push("🎉 Tudo conciliado. Boa semana!");
  else {
    if (faltam) l.push(`• ${faltam} pra nomear (mande *pendentes*)`);
    if (aIdentificar) l.push(`• ${aIdentificar} em *A identificar* (no app)`);
    if (soNoApp.length) {
      l.push("• Lançado no app, mas não apareceu no banco:");
      for (const t of soNoApp.slice(0, 5)) l.push(`   – ${t.nome} · ${reais(t.valor)} · ${t.data.slice(8, 10)}/${t.data.slice(5, 7)}`);
      if (soNoApp.length > 5) l.push(`   – e mais ${soNoApp.length - 5}`);
    }
  }
  return l.join("\n");
}
