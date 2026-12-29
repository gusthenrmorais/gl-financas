"use client";
// Filtro dos relatórios: contas/cartões e categorias.
import { useState } from "react";
import type { Estado } from "@/lib/tipos";
import { BolaIcone } from "@/lib/icones";
import { Botao, Modal } from "@/components/ui";
import { Caixa } from "./comum";
import type { FiltroRelatorio } from "./relatorios-calc";

export function ModalFiltroRelatorio({
  estado, filtro, onFechar, onAplicar,
}: {
  estado: Estado; filtro: FiltroRelatorio; onFechar: () => void; onAplicar: (f: FiltroRelatorio) => void;
}) {
  const [contas, setContas] = useState<string[]>(filtro.contas);
  const [cats, setCats] = useState<string[]>(filtro.categorias);
  const alternar = (lista: string[], id: string) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);

  const opcoesContas = [
    ...estado.contas.filter((c) => !c.arquivada).map((c) => ({ id: c.id, nome: c.nome, cor: c.cor, icone: "banco" })),
    ...estado.cartoes.filter((c) => !c.arquivado).map((c) => ({ id: c.id, nome: c.nome, cor: c.cor, icone: "cartao" })),
  ];
  const pais = estado.categorias.filter((c) => !c.paiId && !c.arquivada);
  const grupos = [
    { titulo: "Categorias de despesa", itens: pais.filter((c) => c.tipo === "despesa") },
    { titulo: "Categorias de receita", itens: pais.filter((c) => c.tipo === "receita") },
  ];

  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo="Filtrar relatório"
      largura={620}
      rodape={
        <>
          <Botao tipo="texto" onClick={() => { setContas([]); setCats([]); }}>Limpar</Botao>
          <Botao onClick={() => onAplicar({ contas, categorias: cats })}>Aplicar</Botao>
        </>
      }
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[14px] font-bold">Contas e cartões</h3>
          <div className="max-h-[50vh] overflow-y-auto">
            {opcoesContas.map((c) => (
              <Item key={c.id} {...c} marcado={contas.includes(c.id)} onClick={() => setContas((l) => alternar(l, c.id))} />
            ))}
          </div>
        </div>
        <div className="max-h-[56vh] overflow-y-auto">
          {grupos.map((g) => (
            <div key={g.titulo} className="mb-4">
              <h3 className="mb-2 text-[14px] font-bold">{g.titulo}</h3>
              {g.itens.map((c) => (
                <Item key={c.id} id={c.id} nome={c.nome} cor={c.cor} icone={c.icone} marcado={cats.includes(c.id)} onClick={() => setCats((l) => alternar(l, c.id))} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[12px] text-suave">Sem nada marcado, o relatório usa tudo. Subcategorias entram junto com a categoria-pai.</p>
    </Modal>
  );
}

function Item({ nome, cor, icone, marcado, onClick }: { id: string; nome: string; cor: string; icone: string; marcado: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-black/5">
      <Caixa marcada={marcado} />
      <BolaIcone icone={icone} cor={cor} size={24} />
      <span className="truncate">{nome}</span>
    </button>
  );
}
