// Aviso no celular do outro quando alguém lança despesa à mão (cartão incluído). Fixa que se estende sozinha,
// movimento do banco e as demais parcelas de um parcelamento não contam.
import type { Estado, Transacao } from "./tipos";
import { reais } from "./formato";

export const eDespesaLancada = (t: Transacao) => (t.tipo === "despesa" || t.tipo === "cartao") && !t.bancoId && !t.ignorar;

/** Despesas novas lançadas neste aparelho desde o último salvamento (uma por parcelamento/repetição). */
export function despesasNovas(antes: { ids: Set<string>; grupos: Set<string> }, agora: Transacao[]): string[] {
  const vistos = new Set<string>();
  const ids: string[] = [];
  for (const t of agora) {
    if (antes.ids.has(t.id) || !eDespesaLancada(t)) continue;
    if (t.grupoId) {
      if (antes.grupos.has(t.grupoId) || vistos.has(t.grupoId)) continue;
      vistos.add(t.grupoId);
    }
    ids.push(t.id);
  }
  return ids;
}

export function conhecidos(ts: Transacao[]) {
  return { ids: new Set(ts.map((t) => t.id)), grupos: new Set(ts.flatMap((t) => (t.grupoId ? [t.grupoId] : []))) };
}

function linha(t: Transacao, estado: Estado): string {
  const valor = t.totalParcelas && t.totalParcelas > 1 ? `${t.totalParcelas}x de ${reais(t.valor)}` : reais(t.valor);
  const cat = estado.categorias.find((c) => c.id === t.categoriaId)?.nome;
  const cartao = t.tipo === "cartao" ? estado.cartoes.find((c) => c.id === t.cartaoId)?.nome : undefined;
  return [valor, t.descricao || cat || "Despesa", cartao ? `cartão ${cartao}` : cat].filter(Boolean).join(" · ");
}

export function notificacaoLancamento(nome: string, ts: Transacao[], estado: Estado): { titulo: string; corpo: string; url: string } | null {
  if (!ts.length) return null;
  const url = ts.every((t) => t.tipo === "cartao") ? "/transacoes?tipo=cartao" : "/transacoes?tipo=despesa";
  if (ts.length === 1) return { titulo: `💸 ${nome} lançou uma despesa`, corpo: linha(ts[0], estado), url };
  const total = ts.reduce((s, t) => s + t.valor, 0);
  const nomes = ts.slice(0, 3).map((t) => t.descricao || "Despesa");
  const lista = ts.length > 3 ? `${nomes.join(", ")} e mais ${ts.length - 3}` : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
  return { titulo: `💸 ${nome} lançou ${ts.length} despesas`, corpo: `${reais(total)}: ${lista}.`, url };
}
