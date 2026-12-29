"use client";
// Estado do app (zustand). Guarda no navegador (localStorage) e, se a nuvem estiver ligada, sincroniza (sync.ts).
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Cartao, Categoria, Conta, Estado, FiltroSalvo, Objetivo, MovimentoObjetivo, Orcamento, PagamentoFatura,
  Preferencias, Tag, Transacao,
} from "./tipos";
import { estadoInicial } from "./inicial";
import { mesAtual, novoId, somarMeses, somarMesesData } from "./formato";
import { MESES_FIXA } from "./lancamentos";
import { faturaDaCompra } from "./calculos";

export type Escopo = "esta" | "proximas" | "todas";

interface Acoes {
  // seleção de mês global (topo)
  mes: string;
  setMes: (m: string) => void;

  addTransacoes: (ts: Transacao[]) => void;
  editarTransacao: (id: string, patch: Partial<Transacao>, escopo?: Escopo) => void;
  removerTransacao: (id: string, escopo?: Escopo) => void;
  removerVarias: (ids: string[]) => void;
  efetivar: (id: string, paga: boolean) => void;

  salvarConta: (c: Conta) => void;
  removerConta: (id: string) => void;
  salvarCartao: (c: Cartao) => void;
  removerCartao: (id: string) => void;
  pagarFatura: (p: Omit<PagamentoFatura, "id">) => void;
  removerPagamento: (id: string) => void;

  salvarCategoria: (c: Categoria) => void;
  removerCategoria: (id: string) => void;
  salvarTag: (t: Tag) => void;
  removerTag: (id: string) => void;

  salvarOrcamentos: (mes: string, itens: Omit<Orcamento, "id" | "mes">[]) => void;
  copiarOrcamento: (de: string, para: string) => void;
  removerOrcamento: (id: string) => void;

  salvarObjetivo: (o: Objetivo) => void;
  removerObjetivo: (id: string) => void;
  movimentarObjetivo: (id: string, m: Omit<MovimentoObjetivo, "id">) => void;

  salvarFiltro: (f: FiltroSalvo) => void;
  removerFiltro: (id: string) => void;

  setPreferencias: (p: Partial<Preferencias>) => void;
  substituirEstado: (e: Estado) => void;
  estenderFixas: () => void;
}

export type Loja = Estado & Acoes;

function dadosDe(s: Loja): Estado {
  const { versao, contas, cartoes, categorias, tags, transacoes, pagamentosFatura, orcamentos, objetivos, filtrosSalvos, preferencias } = s;
  return { versao, contas, cartoes, categorias, tags, transacoes, pagamentosFatura, orcamentos, objetivos, filtrosSalvos, preferencias };
}
export { dadosDe };

/** Transações do mesmo grupo atingidas pelo escopo. */
function alvo(ts: Transacao[], id: string, escopo: Escopo): Set<string> {
  const t = ts.find((x) => x.id === id);
  if (!t) return new Set();
  if (escopo === "esta" || !t.grupoId) return new Set([id]);
  // "esta e as próximas": parcelas de cartão têm a mesma data de compra, então compara pela parcela/fatura
  const ordem = (x: Transacao) => (x.parcela != null && t.parcela != null ? String(x.parcela).padStart(3, "0") : (x.fatura ?? x.data));
  return new Set(
    ts.filter((x) => x.grupoId === t.grupoId && (escopo === "todas" || ordem(x) >= ordem(t))).map((x) => x.id),
  );
}

export const useLoja = create<Loja>()(
  persist(
    (set, get) => ({
      ...estadoInicial(),
      mes: mesAtual(),
      setMes: (mes) => set({ mes }),

      addTransacoes: (novas) => set((s) => ({ transacoes: [...s.transacoes, ...novas] })),
      editarTransacao: (id, patch, escopo = "esta") =>
        set((s) => {
          const ids = alvo(s.transacoes, id, escopo);
          // nas outras do grupo não mexe em data/fatura/parcela/paga
          const resto: Partial<Transacao> = { ...patch };
          for (const k of ["id", "data", "fatura", "parcela", "totalParcelas", "paga"] as const) delete resto[k];
          return {
            transacoes: s.transacoes.map((t) => {
              if (!ids.has(t.id)) return t;
              return t.id === id ? { ...t, ...patch } : { ...t, ...resto };
            }),
          };
        }),
      removerTransacao: (id, escopo = "esta") =>
        set((s) => {
          const ids = alvo(s.transacoes, id, escopo);
          return { transacoes: s.transacoes.filter((t) => !ids.has(t.id)) };
        }),
      removerVarias: (ids) => set((s) => ({ transacoes: s.transacoes.filter((t) => !ids.includes(t.id)) })),
      efetivar: (id, paga) => set((s) => ({ transacoes: s.transacoes.map((t) => (t.id === id ? { ...t, paga } : t)) })),

      salvarConta: (c) =>
        set((s) => ({ contas: s.contas.some((x) => x.id === c.id) ? s.contas.map((x) => (x.id === c.id ? c : x)) : [...s.contas, c] })),
      removerConta: (id) =>
        set((s) => {
          const contas = s.contas.filter((c) => c.id !== id);
          const outra = contas.find((c) => !c.arquivada) ?? contas[0];
          return {
            contas,
            transacoes: s.transacoes.filter((t) => t.contaId !== id && t.contaDestinoId !== id),
            pagamentosFatura: s.pagamentosFatura.filter((p) => p.contaId !== id),
            // cartão que era pago por essa conta passa a ser pago pela próxima
            cartoes: s.cartoes.map((c) => (c.contaPagamentoId === id && outra ? { ...c, contaPagamentoId: outra.id } : c)),
          };
        }),
      salvarCartao: (c) =>
        set((s) => {
          const existia = s.cartoes.find((x) => x.id === c.id);
          const cartoes = existia ? s.cartoes.map((x) => (x.id === c.id ? c : x)) : [...s.cartoes, c];
          // mudou fechamento/vencimento: recalcula fatura das compras simples (não parceladas)
          let transacoes = s.transacoes;
          if (existia && (existia.diaFechamento !== c.diaFechamento || existia.diaVencimento !== c.diaVencimento)) {
            transacoes = s.transacoes.map((t) =>
              t.tipo === "cartao" && t.cartaoId === c.id && !t.totalParcelas ? { ...t, fatura: faturaDaCompra(c, t.data) } : t,
            );
          }
          return { cartoes, transacoes };
        }),
      removerCartao: (id) =>
        set((s) => ({
          cartoes: s.cartoes.filter((c) => c.id !== id),
          transacoes: s.transacoes.filter((t) => t.cartaoId !== id),
          pagamentosFatura: s.pagamentosFatura.filter((p) => p.cartaoId !== id),
        })),
      pagarFatura: (p) => set((s) => ({ pagamentosFatura: [...s.pagamentosFatura, { ...p, id: novoId() }] })),
      removerPagamento: (id) => set((s) => ({ pagamentosFatura: s.pagamentosFatura.filter((p) => p.id !== id) })),

      salvarCategoria: (c) =>
        set((s) => ({
          categorias: s.categorias.some((x) => x.id === c.id) ? s.categorias.map((x) => (x.id === c.id ? c : x)) : [...s.categorias, c],
        })),
      removerCategoria: (id) =>
        set((s) => {
          const cat = s.categorias.find((c) => c.id === id);
          const saem = new Set(s.categorias.filter((c) => c.id === id || c.paiId === id).map((c) => c.id));
          // lançamentos ficam: os da subcategoria sobem pra categoria-mãe, os outros ficam sem categoria
          const destino = cat?.paiId;
          return {
            categorias: s.categorias.filter((c) => !saem.has(c.id)),
            orcamentos: s.orcamentos.filter((o) => !saem.has(o.categoriaId)),
            transacoes: s.transacoes.map((t) => (t.categoriaId && saem.has(t.categoriaId) ? { ...t, categoriaId: destino } : t)),
          };
        }),
      salvarTag: (t) => set((s) => ({ tags: s.tags.some((x) => x.id === t.id) ? s.tags.map((x) => (x.id === t.id ? t : x)) : [...s.tags, t] })),
      removerTag: (id) =>
        set((s) => ({ tags: s.tags.filter((t) => t.id !== id), transacoes: s.transacoes.map((t) => ({ ...t, tags: t.tags.filter((x) => x !== id) })) })),

      salvarOrcamentos: (mes, itens) =>
        set((s) => ({
          orcamentos: [
            ...s.orcamentos.filter((o) => o.mes !== mes),
            ...itens.filter((i) => i.valor > 0).map((i) => {
              const antes = s.orcamentos.find((o) => o.mes === mes && o.categoriaId === i.categoriaId);
              return { ...(antes?.junto ? { junto: antes.junto } : {}), ...(antes?.nome ? { nome: antes.nome } : {}), ...i, id: novoId(), mes };
            }),
          ],
        })),
      copiarOrcamento: (de, para) =>
        set((s) => ({
          orcamentos: [
            ...s.orcamentos.filter((o) => o.mes !== para),
            ...s.orcamentos.filter((o) => o.mes === de).map((o) => ({ ...o, id: novoId(), mes: para })),
          ],
        })),
      removerOrcamento: (id) => set((s) => ({ orcamentos: s.orcamentos.filter((o) => o.id !== id) })),

      salvarObjetivo: (o) =>
        set((s) => ({ objetivos: s.objetivos.some((x) => x.id === o.id) ? s.objetivos.map((x) => (x.id === o.id ? o : x)) : [...s.objetivos, o] })),
      removerObjetivo: (id) => set((s) => ({ objetivos: s.objetivos.filter((o) => o.id !== id) })),
      movimentarObjetivo: (id, m) =>
        set((s) => ({
          objetivos: s.objetivos.map((o) => (o.id === id ? { ...o, movimentos: [...o.movimentos, { ...m, id: novoId() }] } : o)),
        })),

      salvarFiltro: (f) =>
        set((s) => ({ filtrosSalvos: s.filtrosSalvos.some((x) => x.id === f.id) ? s.filtrosSalvos.map((x) => (x.id === f.id ? f : x)) : [...s.filtrosSalvos, f] })),
      removerFiltro: (id) => set((s) => ({ filtrosSalvos: s.filtrosSalvos.filter((f) => f.id !== id) })),

      setPreferencias: (p) => set((s) => ({ preferencias: { ...s.preferencias, ...p } })),
      substituirEstado: (e) => set(() => ({ ...e })),

      estenderFixas: () => {
        const s = get();
        const limite = somarMeses(mesAtual(), 12);
        const grupos = new Map<string, Transacao[]>();
        s.transacoes.filter((t) => t.fixa && t.grupoId).forEach((t) => grupos.set(t.grupoId!, [...(grupos.get(t.grupoId!) ?? []), t]));
        const novas: Transacao[] = [];
        grupos.forEach((ts) => {
          const ultima = ts.reduce((a, b) => (a.data > b.data ? a : b));
          if (ultima.data.slice(0, 7) >= limite) return;
          const cartao = s.cartoes.find((c) => c.id === ultima.cartaoId);
          for (let i = 1; i <= MESES_FIXA; i++) {
            const data = somarMesesData(ultima.data, i);
            if (data.slice(0, 7) > somarMeses(limite, 12)) break;
            novas.push({
              ...ultima,
              id: novoId(),
              data,
              paga: ultima.tipo === "cartao",
              fatura: ultima.tipo === "cartao" && cartao ? faturaDaCompra(cartao, data) : undefined,
              criadaEm: new Date().toISOString(),
            });
          }
        });
        if (novas.length) set({ transacoes: [...s.transacoes, ...novas] });
      },
    }),
    {
      name: "gl-financas",
      version: 1,
      partialize: (s) => dadosDe(s as Loja),
      skipHydration: true,
    },
  ),
);

/** Lê o estado (só dados) fora de componentes. */
export const estadoAtual = (): Estado => dadosDe(useLoja.getState());
