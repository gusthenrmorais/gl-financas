"use client";
// Estado de tela compartilhado: qual formulário está aberto e com o quê.
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { Estado, TipoTransacao, Transacao } from "./tipos";
import { useLoja, dadosDe } from "./store";

export interface PedidoForm {
  tipo: TipoTransacao;
  editar?: Transacao;
  padrao?: Partial<Transacao>;
}

interface UI {
  form: PedidoForm | null;
  abrirForm: (p: PedidoForm) => void;
  fecharForm: () => void;
}

export const useUI = create<UI>()((set) => ({
  form: null,
  abrirForm: (form) => set({ form }),
  fecharForm: () => set({ form: null }),
}));

/** Todos os dados (só dados, sem ações), re-renderiza quando algo muda. */
export function useEstado(): Estado {
  return useLoja(useShallow((s) => dadosDe(s)));
}

export const CORES_TIPO: Record<TipoTransacao, string> = {
  despesa: "#F44336",
  receita: "#4CAF50",
  cartao: "#00796B",
  transferencia: "#2962FF",
};
