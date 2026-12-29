// Exportar CSV e ler extratos (CSV/OFX) pra importar. Tudo no navegador.
import type { Estado } from "./tipos";
import { dataBR, paraCentavos } from "./formato";
import { dataDeExibicao } from "./calculos";
import { descricaoCompleta } from "./lancamentos";

function baixar(nome: string, conteudo: string, tipo = "text/csv;charset=utf-8") {
  const blob = new Blob(["﻿" + conteudo], { type: tipo });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const csvCampo = (v: string | number) => {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const TIPO_NOME = { despesa: "Despesa", receita: "Receita", cartao: "Despesa cartão", transferencia: "Transferência" };

export function exportarCSV(e: Estado, ids?: string[]) {
  const linhas = [["Data", "Descrição", "Valor", "Tipo", "Categoria", "Conta/Cartão", "Situação", "Tags", "Observação"]];
  const ts = (ids ? e.transacoes.filter((t) => ids.includes(t.id)) : e.transacoes)
    .slice()
    .sort((a, b) => dataDeExibicao(e, a).localeCompare(dataDeExibicao(e, b)));
  for (const t of ts) {
    const sinal = t.tipo === "receita" ? 1 : -1;
    const conta =
      t.tipo === "cartao"
        ? e.cartoes.find((c) => c.id === t.cartaoId)?.nome
        : t.tipo === "transferencia"
          ? `${e.contas.find((c) => c.id === t.contaId)?.nome} → ${e.contas.find((c) => c.id === t.contaDestinoId)?.nome}`
          : e.contas.find((c) => c.id === t.contaId)?.nome;
    linhas.push([
      dataBR(t.data),
      descricaoCompleta(t),
      ((sinal * t.valor) / 100).toFixed(2).replace(".", ","),
      TIPO_NOME[t.tipo],
      e.categorias.find((c) => c.id === t.categoriaId)?.nome ?? "",
      conta ?? "",
      t.paga ? "Efetivada" : "Pendente",
      t.tags.map((id) => e.tags.find((x) => x.id === id)?.nome).filter(Boolean).join(", "),
      t.observacao,
    ]);
  }
  baixar(`gl-financas-transacoes.csv`, linhas.map((l) => l.map(csvCampo).join(";")).join("\n"));
}

export function exportarBackup(e: Estado) {
  baixar(`gl-financas-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(e), "application/json");
}

export interface LinhaImportada {
  data: string; // AAAA-MM-DD
  descricao: string;
  valor: number; // centavos com sinal (negativo = saída)
  categoria?: string;
  conta?: string;
}

/** Converte "dd/mm/aaaa", "aaaa-mm-dd" ou "aaaammdd" em AAAA-MM-DD. */
export function lerData(s: string): string | null {
  s = s.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const ano = m[3].length === 2 ? "20" + m[3] : m[3];
    return `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function separarCSV(linha: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      if (aspas && linha[i + 1] === '"') { cur += '"'; i++; } else aspas = !aspas;
    } else if (ch === sep && !aspas) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** CSV com cabeçalho. Procura colunas de data, descrição, valor (ou entrada/saída), categoria e conta. */
export function lerCSV(texto: string): LinhaImportada[] {
  const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return [];
  const sep = (linhas[0].match(/;/g)?.length ?? 0) >= (linhas[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const cab = separarCSV(linhas[0], sep).map(norm);
  const idx = (...nomes: string[]) => cab.findIndex((c) => nomes.some((n) => c.includes(n)));
  const iData = idx("data", "date");
  const iDesc = idx("descri", "historico", "memo", "lancamento", "titulo");
  const iValor = idx("valor", "amount", "quantia");
  const iEntrada = idx("entrada", "credito");
  const iSaida = idx("saida", "debito");
  const iCat = idx("categoria", "category");
  const iConta = idx("conta", "account", "cartao");
  const iTipo = idx("tipo", "type");
  const res: LinhaImportada[] = [];
  for (const l of linhas.slice(1)) {
    const c = separarCSV(l, sep);
    const data = iData >= 0 ? lerData(c[iData] ?? "") : null;
    if (!data) continue;
    let valor = 0;
    if (iValor >= 0) valor = paraCentavos(c[iValor] ?? "");
    else valor = paraCentavos(c[iEntrada] ?? "") - Math.abs(paraCentavos(c[iSaida] ?? ""));
    if (iTipo >= 0 && /despesa|debito|saida/.test(norm(c[iTipo] ?? "")) && valor > 0) valor = -valor;
    if (!valor) continue;
    res.push({
      data,
      descricao: iDesc >= 0 ? c[iDesc] : "",
      valor,
      categoria: iCat >= 0 ? c[iCat] : undefined,
      conta: iConta >= 0 ? c[iConta] : undefined,
    });
  }
  return res;
}

/** OFX (extrato de banco). */
export function lerOFX(texto: string): LinhaImportada[] {
  const res: LinhaImportada[] = [];
  const blocos = texto.split(/<STMTTRN>/i).slice(1);
  const tag = (b: string, t: string) => b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, "i"))?.[1]?.trim() ?? "";
  for (const b of blocos) {
    const data = lerData(tag(b, "DTPOSTED"));
    const valor = Math.round(Number(tag(b, "TRNAMT").replace(",", ".")) * 100);
    if (!data || !valor) continue;
    res.push({ data, valor, descricao: tag(b, "MEMO") || tag(b, "NAME") });
  }
  return res;
}
