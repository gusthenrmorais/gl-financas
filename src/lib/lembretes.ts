// Lembretes de contas a pagar no WhatsApp: 20h da véspera e 14h do dia do vencimento (horário de Brasília).
// Entram as despesas e transferências ainda não feitas do dia e a fatura do cartão que vence no dia (se tiver saldo a pagar).
import type { Estado } from "./tipos";
import { datasFatura, pagoFatura, totalFatura } from "./calculos";
import { reais } from "./formato";

export type Quando = "vespera" | "dia";

export interface ContaAPagar {
  id?: string; // transação (fatura não tem)
  cartaoId?: string; // fatura do cartão
  nome: string;
  valor: number;
  codigo?: string; // linha digitável / Pix copia e cola, se estiver na observação
}

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Soma dias numa data AAAA-MM-DD. */
export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Código de boleto (44 a 48 dígitos) ou Pix copia e cola escrito na observação. */
function codigoDe(obs: string): string | undefined {
  const pix = obs.match(/000201\S{20,}/);
  if (pix) return pix[0];
  const boleto = obs.match(/[\d.\s]{44,60}/)?.[0].replace(/\D/g, "");
  return boleto && boleto.length >= 44 && boleto.length <= 48 ? boleto : undefined;
}

export function contasDoDia(estado: Estado, dia: string): ContaAPagar[] {
  const contas: ContaAPagar[] = estado.transacoes
    .filter((t) => (t.tipo === "despesa" || t.tipo === "transferencia") && !t.paga && !t.ignorar && t.data === dia)
    .sort((a, b) => b.valor - a.valor)
    .map((t) => ({ id: t.id, nome: t.descricao || "Conta", valor: t.valor, codigo: codigoDe(t.observacao ?? "") }));
  for (const c of estado.cartoes) {
    if (c.arquivado) continue;
    const mes = dia.slice(0, 7);
    if (datasFatura(c, mes).vencimento !== dia) continue;
    const falta = totalFatura(estado, c.id, mes) - pagoFatura(estado, c.id, mes);
    if (falta > 0) contas.unshift({ cartaoId: c.id, nome: `Fatura do ${c.nome}`, valor: falta });
  }
  return contas;
}

export function textoLembreteContas(quando: Quando, dia: string, contas: ContaAPagar[]): string | null {
  if (!contas.length) return null;
  const [, m, d] = dia.split("-");
  const semana = DIAS[new Date(`${dia}T12:00:00Z`).getUTCDay()];
  const total = contas.reduce((s, c) => s + c.valor, 0);
  const l = [quando === "vespera" ? `📅 *Amanhã vence* (${semana}, ${d}/${m})` : `⏰ *Vence hoje* (${semana}, ${d}/${m})`, ""];
  for (const c of contas) {
    l.push(`• ${c.nome}: *${reais(c.valor)}*`);
    if (c.codigo) l.push(`  ${c.codigo}`);
  }
  if (contas.length > 1) l.push("", `Total: *${reais(total)}*`);
  l.push("", quando === "vespera" ? "Deixa separado pra pagar amanhã 😉" : "Pagou? Marque como paga no GL ✅");
  return l.join("\n");
}

/** Notificação no celular: curta, e o toque abre a lista do dia. */
export function notificacaoContas(quando: Quando, dia: string, contas: ContaAPagar[]): { titulo: string; corpo: string; url: string } | null {
  if (!contas.length) return null;
  const total = contas.reduce((s, c) => s + c.valor, 0);
  const n = contas.length;
  const titulo = quando === "vespera" ? (n === 1 ? "Tem conta a vencer amanhã" : "Tem contas a vencer amanhã") : n === 1 ? "Tem conta vencendo hoje" : "Tem contas vencendo hoje";
  const lista = contas.slice(0, 3).map((c) => c.nome.split(",")[0]).join(", ") + (n > 3 ? ` e mais ${n - 3}` : "");
  return { titulo, corpo: `${n === 1 ? "1 conta" : `${n} contas`}, ${reais(total)}: ${lista}. Toque para ver a lista.`, url: `/vencimentos?dia=${dia}` };
}
