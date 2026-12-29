// Qual fatura cada aba da tela de Cartões mostra.
import type { Cartao, Estado } from "@/lib/tipos";
import { datasFatura, faturaAtual, faturaDaCompra, faturasDoCartao, statusFatura } from "@/lib/calculos";
import { hoje, somarMeses } from "@/lib/formato";

export type Aba = "abertas" | "fechadas";

/** Aba "Faturas abertas": a fatura atual; se ela já fechou sem pagar, a que está aberta agora. */
export function faturaAberta(e: Estado, c: Cartao, dia = hoje()): string {
  const f = faturaAtual(e, c, dia);
  return statusFatura(e, c, f, dia) === "fechada" ? faturaDaCompra(c, dia) : f;
}

/** Aba "Faturas fechadas": a fatura fechada e não paga mais antiga; senão, a última que já fechou. */
export function faturaFechada(e: Estado, c: Cartao, dia = hoje()): string {
  const devendo = faturasDoCartao(e, c.id).find((f) => statusFatura(e, c, f, dia) === "fechada");
  if (devendo) return devendo;
  // a última cujo fechamento já passou (com ou sem compras)
  let f = faturaDaCompra(c, dia);
  while (datasFatura(c, f).fechamento > dia) f = somarMeses(f, -1);
  return f;
}

export function faturaDaAba(e: Estado, c: Cartao, aba: Aba): string {
  return aba === "abertas" ? faturaAberta(e, c) : faturaFechada(e, c);
}
