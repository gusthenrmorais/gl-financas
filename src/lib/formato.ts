// Formatação e datas. Tudo em horário local (a casa usa o app no Brasil).

const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** 123456 → "R$ 1.234,56" */
export function reais(centavos: number): string {
  return fmtBRL.format(centavos / 100).replace(/ /g, " ");
}

/** "1.234,56" | "1234.56" | "1234" → centavos */
export function paraCentavos(texto: string): number {
  const limpo = texto.replace(/[^\d,.-]/g, "");
  if (!limpo) return 0;
  let n: number;
  if (limpo.includes(",")) n = Number(limpo.replace(/\./g, "").replace(",", "."));
  else n = Number(limpo);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
export const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const DIAS_SEMANA_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const pad = (n: number) => String(n).padStart(2, "0");

export function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function ontem(): string {
  return somarDias(hoje(), -1);
}

export function mesAtual(): string {
  return hoje().slice(0, 7);
}

export function partes(data: string): { ano: number; mes: number; dia: number } {
  const [ano, mes, dia] = data.split("-").map(Number);
  return { ano, mes, dia: dia || 1 };
}

export function montarData(ano: number, mes: number, dia: number): string {
  // mes 1..12, ajusta transbordo e limita o dia ao último dia do mês
  const base = new Date(ano, mes - 1, 1);
  const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(Math.min(dia, ultimo))}`;
}

export function somarDias(data: string, dias: number): string {
  const { ano, mes, dia } = partes(data);
  const d = new Date(ano, mes - 1, dia + dias);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Soma meses mantendo o dia (limitado ao fim do mês). */
export function somarMesesData(data: string, n: number): string {
  const { ano, mes, dia } = partes(data);
  return montarData(ano, mes + n, dia);
}

export function somarMeses(mesRef: string, n: number): string {
  const { ano, mes } = partes(mesRef + "-01");
  return montarData(ano, mes + n, 1).slice(0, 7);
}

export function ultimoDiaDoMes(mesRef: string): string {
  const { ano, mes } = partes(mesRef + "-01");
  return montarData(ano, mes, 31);
}

export function diasNoMes(mesRef: string): number {
  return partes(ultimoDiaDoMes(mesRef)).dia;
}

/** "2026-12" → "Dezembro" */
export function nomeMes(mesRef: string, maiuscula = true): string {
  const n = MESES[partes(mesRef + "-01").mes - 1];
  return maiuscula ? n[0].toUpperCase() + n.slice(1) : n;
}

/** "2026-12-04" → "04/12/2026" */
export function dataBR(data: string): string {
  const { ano, mes, dia } = partes(data);
  return `${pad(dia)}/${pad(mes)}/${ano}`;
}

/** "2026-12-11" → "11 de dezembro de 2026" */
export function dataExtenso(data: string): string {
  const { ano, mes, dia } = partes(data);
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

/** "2026-12-11" → "11 de dez de 2026" */
export function dataCurta(data: string): string {
  const { ano, mes, dia } = partes(data);
  return `${dia} de ${MESES_CURTOS[mes - 1]} de ${ano}`;
}

export function diaDaSemana(data: string): number {
  const { ano, mes, dia } = partes(data);
  return new Date(ano, mes - 1, dia).getDay();
}

export function porcentagem(parte: number, total: number, casas = 2): string {
  if (!total) return (0).toFixed(casas) + "%";
  return ((parte / total) * 100).toFixed(casas) + "%";
}

export function novoId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
