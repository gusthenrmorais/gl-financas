"use client";
// Tags: etiquetas livres nas transações (histórico, editar, apagar).
import { useState } from "react";
import { ArrowDown, ArrowUp, History, Pencil, Trash2 } from "lucide-react";
import type { Tag } from "@/lib/tipos";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { dataBR, novoId, reais } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import { aviso, Botao, Card, Confirmar, Modal, Tabela, TituloPagina } from "@/components/ui";
import { CampoTexto } from "@/components/gestao/comum";

export default function Pagina() {
  const estado = useEstado();
  const salvarTag = useLoja((s) => s.salvarTag);
  const removerTag = useLoja((s) => s.removerTag);

  const [desc, setDesc] = useState(false);
  const [form, setForm] = useState<{ editar?: Tag } | null>(null);
  const [historico, setHistorico] = useState<Tag | null>(null);
  const [apagar, setApagar] = useState<Tag | null>(null);

  const tags = [...estado.tags].sort((a, b) => (desc ? -1 : 1) * a.nome.localeCompare(b.nome, "pt-BR"));
  const usos = (id: string) => estado.transacoes.filter((t) => t.tags.includes(id)).length;

  return (
    <div>
      <TituloPagina direita={<Botao onClick={() => setForm({})}>Nova tag</Botao>}>Tags</TituloPagina>
      <Card className="overflow-hidden py-2">
        <Tabela
          cabecalho={
            <tr>
              <th className="px-6 py-3 font-medium">
                <button onClick={() => setDesc((d) => !d)} className="flex items-center gap-1">
                  Nome {desc ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                </button>
              </th>
              <th className="px-6 py-3 text-right font-medium">Ações</th>
            </tr>
          }
        >
          {tags.map((t) => (
            <tr key={t.id} className="border-b border-linha last:border-0">
              <td className="px-6 py-3">{t.nome}</td>
              <td className="px-6 py-1.5">
                <div className="flex justify-end gap-1 text-suave">
                  <Acao titulo="Histórico" onClick={() => setHistorico(t)}><History size={15} /></Acao>
                  <Acao titulo="Editar" onClick={() => setForm({ editar: t })}><Pencil size={15} /></Acao>
                  <Acao titulo="Apagar" onClick={() => setApagar(t)}><Trash2 size={15} /></Acao>
                </div>
              </td>
            </tr>
          ))}
          {tags.length === 0 && (
            <tr>
              <td colSpan={2} className="px-6 py-10 text-center text-suave">
                Nenhuma tag ainda. Tags servem pra agrupar transações de categorias diferentes (ex.: &quot;viagem&quot;, &quot;reforma&quot;).
              </td>
            </tr>
          )}
        </Tabela>
      </Card>

      {form && (
        <ModalTag
          inicial={form.editar}
          existentes={estado.tags}
          onFechar={() => setForm(null)}
          onSalvar={(t) => {
            salvarTag(t);
            setForm(null);
            aviso(form.editar ? "Tag atualizada" : "Tag criada");
          }}
        />
      )}
      {historico && <ModalHistorico tag={historico} onFechar={() => setHistorico(null)} />}
      <Confirmar
        aberto={!!apagar}
        titulo="Apagar tag"
        onFechar={() => setApagar(null)}
        onConfirmar={() => {
          if (apagar) removerTag(apagar.id);
          aviso("Tag apagada");
        }}
      >
        Apagar a tag <b>{apagar?.nome}</b>?
        {apagar && usos(apagar.id) > 0 && <> Ela sai de {usos(apagar.id)} transação(ões); as transações continuam.</>}
      </Confirmar>
    </div>
  );
}

function Acao({ titulo, onClick, children }: { titulo: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={titulo} aria-label={titulo} onClick={onClick} className="rounded-full p-2 hover:bg-black/5 hover:text-texto">
      {children}
    </button>
  );
}

function ModalTag({ inicial, existentes, onFechar, onSalvar }: { inicial?: Tag; existentes: Tag[]; onFechar: () => void; onSalvar: (t: Tag) => void }) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const limpo = nome.trim();
  const repetida = existentes.some((t) => t.id !== inicial?.id && t.nome.trim().toLowerCase() === limpo.toLowerCase());
  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo={inicial ? "Editar tag" : "Nova tag"}
      largura={400}
      rodape={
        <>
          <Botao tipo="texto" onClick={onFechar}>Cancelar</Botao>
          <Botao desativado={!limpo || repetida} onClick={() => onSalvar({ id: inicial?.id ?? novoId(), nome: limpo })}>Salvar</Botao>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); if (limpo && !repetida) onSalvar({ id: inicial?.id ?? novoId(), nome: limpo }); }}>
        <CampoTexto rotulo="Nome" valor={nome} onChange={setNome} autoFocus />
      </form>
      {repetida && <p className="mt-1 text-[12px] text-despesa">Já existe uma tag com esse nome.</p>}
    </Modal>
  );
}

function ModalHistorico({ tag, onFechar }: { tag: Tag; onFechar: () => void }) {
  const estado = useEstado();
  const lista = estado.transacoes.filter((t) => t.tags.includes(tag.id)).sort((a, b) => b.data.localeCompare(a.data));
  const contam = lista.filter((t) => !t.ignorar);
  const despesas = contam.filter((t) => t.tipo === "despesa" || t.tipo === "cartao").reduce((s, t) => s + t.valor, 0);
  const receitas = contam.filter((t) => t.tipo === "receita").reduce((s, t) => s + t.valor, 0);
  const sinal = (tipo: string) => (tipo === "receita" ? 1 : tipo === "transferencia" ? 0 : -1);

  return (
    <Modal aberto onFechar={onFechar} titulo={`Histórico · ${tag.nome}`} largura={560}>
      {lista.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-suave">Nenhuma transação com essa tag.</p>
      ) : (
        <>
          <div className="max-h-[55vh] divide-y divide-linha overflow-y-auto pr-1">
            {lista.map((t) => {
              const cat = estado.categorias.find((c) => c.id === t.categoriaId);
              const s = sinal(t.tipo);
              return (
                <div key={t.id} className={`flex items-center gap-3 py-2.5 text-[13px] ${t.ignorar ? "opacity-50" : ""}`}>
                  <BolaIcone icone={cat?.icone ?? (t.tipo === "transferencia" ? "banco" : "outros")} cor={cat?.cor ?? "#9E9E9E"} size={30} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate">
                      {t.descricao || cat?.nome || "Sem descrição"}
                      {t.totalParcelas ? ` ${t.parcela}/${t.totalParcelas}` : ""}
                    </div>
                    <div className="text-[11.5px] text-suave">
                      {dataBR(t.data)}
                      {cat && ` · ${cat.nome}`}
                      {t.ignorar && " · ignorada"}
                    </div>
                  </div>
                  <span style={{ color: s > 0 ? "#4CAF50" : s < 0 ? "#F44336" : "#2962FF" }}>{reais(s < 0 ? -t.valor : t.valor)}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 space-y-1 border-t border-linha pt-3 text-[13.5px]">
            {despesas > 0 && (
              <div className="flex justify-between"><span className="text-suave">Total de despesas</span><b className="text-despesa">{reais(despesas)}</b></div>
            )}
            {receitas > 0 && (
              <div className="flex justify-between"><span className="text-suave">Total de receitas</span><b className="text-receita">{reais(receitas)}</b></div>
            )}
            <div className="flex justify-between">
              <span className="text-suave">{lista.length} transação(ões) · Total</span>
              <b style={{ color: receitas - despesas >= 0 ? "#4CAF50" : "#F44336" }}>{reais(receitas - despesas)}</b>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
