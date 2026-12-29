"use client";
// Gaveta lateral "Filtro de transações": NOVO FILTRO / FILTROS SALVOS.
import { useState } from "react";
import { Check, ChevronDown, Trash2, X } from "lucide-react";
import { useLoja } from "@/lib/store";
import { novoId } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import type { Estado, FiltroTransacoes, TipoTransacao } from "@/lib/tipos";
import { aviso, Botao, cx, Toggle, useFora } from "@/components/ui";
import { FILTRO_VAZIO } from "./logica";

interface Opcao {
  id: string;
  rotulo: string;
  icone?: React.ReactNode;
  grupo?: string;
}

function MultiSelecao({ rotulo, vazio, opcoes, valor, onChange }: { rotulo: string; vazio: string; opcoes: Opcao[]; valor: string[]; onChange: (v: string[]) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useFora<HTMLDivElement>(() => setAberto(false));
  const alternar = (id: string) => onChange(valor.includes(id) ? valor.filter((x) => x !== id) : [...valor, id]);
  const grupos = [...new Set(opcoes.map((o) => o.grupo ?? ""))];
  return (
    <div ref={ref} className="relative">
      <div className="text-[11px] text-suave">{rotulo}</div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setAberto((a) => !a)}
        onKeyDown={(ev) => ev.key === "Enter" && setAberto((a) => !a)}
        className="flex min-h-[38px] cursor-pointer items-center gap-2 border-b-[1.5px] border-linha py-1"
      >
        <div className="flex flex-1 flex-wrap gap-1.5">
          {valor.length === 0 ? (
            <span className="rounded-full border border-linha px-2.5 py-0.5 text-[12px]">{vazio}</span>
          ) : (
            valor.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-roxo-claro px-2.5 py-0.5 text-[12px] text-roxo">
                {opcoes.find((o) => o.id === id)?.rotulo ?? "—"}
                <button
                  aria-label="Remover"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    alternar(id);
                  }}
                >
                  <X size={11} />
                </button>
              </span>
            ))
          )}
        </div>
        <ChevronDown size={16} className="shrink-0 text-suave" />
      </div>
      {aberto && (
        <div className="absolute left-0 right-0 z-10 mt-1 max-h-[260px] overflow-y-auto rounded-xl bg-superficie py-1 sombra-2">
          {opcoes.length === 0 && <div className="px-4 py-2 text-[13px] text-suave">Nada cadastrado</div>}
          {grupos.map((g) => (
            <div key={g}>
              {g && <div className="px-4 pb-1 pt-2 text-[11px] font-medium uppercase text-suave">{g}</div>}
              {opcoes
                .filter((o) => (o.grupo ?? "") === g)
                .map((o) => {
                  const sel = valor.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      onClick={() => alternar(o.id)}
                      className="flex w-full items-center gap-3 px-4 py-1.5 text-left text-[13px] hover:bg-black/5"
                    >
                      <span
                        className={cx("flex h-4 w-4 shrink-0 items-center justify-center rounded border", sel ? "border-roxo bg-roxo text-white" : "border-[#bdbdbd]")}
                      >
                        {sel && <Check size={11} strokeWidth={3} />}
                      </span>
                      {o.icone}
                      <span className="truncate">{o.rotulo}</span>
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TIPOS: { id: TipoTransacao; rotulo: string }[] = [
  { id: "despesa", rotulo: "Despesa" },
  { id: "receita", rotulo: "Receita" },
  { id: "transferencia", rotulo: "Transferência" },
  { id: "cartao", rotulo: "Despesa cartão" },
];

export function FiltroGaveta({
  e, filtro, periodo, onAplicar, onFechar,
}: {
  e: Estado;
  filtro: FiltroTransacoes;
  periodo: { inicio: string; fim: string };
  onAplicar: (f: FiltroTransacoes) => void;
  onFechar: () => void;
}) {
  const [aba, setAba] = useState<"novo" | "salvos">("novo");
  const [f, setF] = useState<FiltroTransacoes>({ ...FILTRO_VAZIO, ...filtro, de: filtro.de ?? periodo.inicio, ate: filtro.ate ?? periodo.fim });
  const [salvar, setSalvar] = useState(false);
  const [nome, setNome] = useState("");
  const set = (p: Partial<FiltroTransacoes>) => setF((x) => ({ ...x, ...p }));

  const categorias: Opcao[] = e.categorias
    .filter((c) => !c.arquivada)
    .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nome.localeCompare(b.nome))
    .map((c) => ({ id: c.id, rotulo: c.nome, grupo: c.tipo === "despesa" ? "Despesas" : "Receitas", icone: <BolaIcone icone={c.icone} cor={c.cor} size={18} /> }));
  const contas: Opcao[] = [
    ...e.contas.filter((c) => !c.arquivada).map((c) => ({ id: c.id, rotulo: c.nome, grupo: "Contas" })),
    ...e.cartoes.filter((c) => !c.arquivado).map((c) => ({ id: c.id, rotulo: c.nome, grupo: "Cartões de crédito" })),
  ];
  const tags: Opcao[] = e.tags.map((t) => ({ id: t.id, rotulo: t.nome }));

  function aplicar() {
    // período igual ao mês da tela não conta como filtro de período
    const limpo: FiltroTransacoes = {
      ...f,
      de: f.de && !(f.de === periodo.inicio && f.ate === periodo.fim) ? f.de : undefined,
      ate: f.ate && !(f.de === periodo.inicio && f.ate === periodo.fim) ? f.ate : undefined,
    };
    if (limpo.de && limpo.ate && limpo.de > limpo.ate) {
      aviso("A data inicial precisa ser antes da final.");
      return;
    }
    if (salvar) {
      if (!nome.trim()) {
        aviso("Dê um nome pro filtro.");
        return;
      }
      useLoja.getState().salvarFiltro({ id: novoId(), nome: nome.trim(), filtro: limpo });
      aviso("Filtro salvo com sucesso.");
    }
    onAplicar(limpo);
    onFechar();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onMouseDown={(ev) => ev.target === ev.currentTarget && onFechar()}>
      <aside className="flex h-full w-full max-w-[400px] flex-col bg-superficie sombra-2">
        <div className="flex items-center justify-between px-6 pb-3 pt-5">
          <h2 className="text-[17px] font-bold">Filtro de transações</h2>
          <button aria-label="Fechar" onClick={onFechar} className="text-suave hover:text-texto">
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 border-b border-linha text-[12px] font-medium uppercase">
          {(
            [
              ["novo", "Novo filtro"],
              ["salvos", "Filtros salvos"],
            ] as const
          ).map(([id, rotulo]) => (
            <button
              key={id}
              onClick={() => setAba(id)}
              className={cx("border-b-2 py-3 uppercase", aba === id ? "border-roxo text-roxo" : "border-transparent text-suave")}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {aba === "novo" ? (
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="text-[11px] text-suave">De</span>
                <input type="date" value={f.de ?? ""} onChange={(ev) => set({ de: ev.target.value || undefined })} className="w-full border-b-[1.5px] border-linha bg-transparent py-1.5 text-[13px] outline-none" />
              </label>
              <label className="block">
                <span className="text-[11px] text-suave">Até</span>
                <input type="date" value={f.ate ?? ""} onChange={(ev) => set({ ate: ev.target.value || undefined })} className="w-full border-b-[1.5px] border-linha bg-transparent py-1.5 text-[13px] outline-none" />
              </label>
            </div>
            <MultiSelecao rotulo="Categorias" vazio="Todas as categorias" opcoes={categorias} valor={f.categorias} onChange={(v) => set({ categorias: v })} />
            <MultiSelecao rotulo="Contas" vazio="Todas as contas" opcoes={contas} valor={f.contas} onChange={(v) => set({ contas: v })} />
            <MultiSelecao rotulo="Tags" vazio="Todas as tags" opcoes={tags} valor={f.tags} onChange={(v) => set({ tags: v })} />
            <MultiSelecao
              rotulo="Situações"
              vazio="Todas as situações"
              opcoes={[
                { id: "paga", rotulo: "Efetivada" },
                { id: "pendente", rotulo: "Pendente" },
              ]}
              valor={f.situacoes}
              onChange={(v) => set({ situacoes: v as FiltroTransacoes["situacoes"] })}
            />
            <MultiSelecao rotulo="Tipos" vazio="Todos os tipos" opcoes={TIPOS} valor={f.tipos} onChange={(v) => set({ tipos: v as TipoTransacao[] })} />
            <div className="flex items-center justify-between pt-2 text-[13px]">
              <span>Salvar filtro personalizado</span>
              <Toggle ligado={salvar} onChange={setSalvar} />
            </div>
            {salvar && (
              <input
                autoFocus
                placeholder="Nome do filtro"
                value={nome}
                onChange={(ev) => setNome(ev.target.value)}
                className="w-full border-b-[1.5px] border-roxo bg-transparent py-1.5 text-[13px] outline-none"
              />
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-3 py-3">
            {e.filtrosSalvos.length === 0 && <p className="px-3 py-8 text-center text-[13px] text-suave">Nenhum filtro salvo ainda.</p>}
            {e.filtrosSalvos.map((s) => (
              <div key={s.id} className="flex items-center gap-2 rounded-xl px-3 py-2.5 hover:bg-black/5">
                <button
                  className="flex-1 text-left text-[13.5px]"
                  onClick={() => {
                    onAplicar({ ...FILTRO_VAZIO, ...s.filtro });
                    onFechar();
                  }}
                >
                  {s.nome}
                </button>
                <button
                  aria-label="Apagar filtro"
                  className="rounded-full p-1.5 text-suave hover:bg-black/5 hover:text-despesa"
                  onClick={() => {
                    useLoja.getState().removerFiltro(s.id);
                    aviso("Filtro apagado.");
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between px-6 py-4">
          <Botao tipo="texto" onClick={onFechar}>Cancelar</Botao>
          {aba === "novo" && <Botao onClick={aplicar}>Aplicar filtros</Botao>}
        </div>
      </aside>
    </div>
  );
}
