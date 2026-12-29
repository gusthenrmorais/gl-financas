"use client";
// Categorias de despesa/receita, com subcategorias, arquivar, mesclar e detalhes.
import { useState } from "react";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, CornerDownRight, FileText, MoreVertical, Pencil, Plus, Shuffle } from "lucide-react";
import type { Categoria, TipoCategoria } from "@/lib/tipos";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { Icone } from "@/lib/icones";
import { aviso, BotaoRedondo, Card, Confirmar, MenuAcoes, SeletorPilula, Tabela } from "@/components/ui";
import { Busca } from "@/components/gestao/comum";
import {
  idsDaFamilia, ModalCategoria, ModalDetalhesCategoria, ModalMesclar, qtdTransacoes,
} from "@/components/gestao/categorias";

const COR: Record<TipoCategoria, string> = { despesa: "#F44336", receita: "#4CAF50" };
const POR_PAGINA = [10, 25, 50, 100];

export default function Pagina() {
  const estado = useEstado();
  const salvarCategoria = useLoja((s) => s.salvarCategoria);
  const removerCategoria = useLoja((s) => s.removerCategoria);

  const [tipo, setTipo] = useState<TipoCategoria>("despesa");
  const [arquivadas, setArquivadas] = useState(false);
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(0);
  const [porPagina, setPorPagina] = useState(50);
  const [form, setForm] = useState<{ editar?: Categoria; paiId?: string } | null>(null);
  const [detalhe, setDetalhe] = useState<Categoria | null>(null);
  const [mesclar, setMesclar] = useState(false);
  const [apagar, setApagar] = useState<Categoria | null>(null);

  const cor = COR[tipo];
  const termo = busca.trim().toLowerCase();
  const doTipo = estado.categorias.filter((c) => c.tipo === tipo);
  const pais = doTipo.filter((c) => !c.paiId).sort((a, b) => a.nome.localeCompare(b.nome));

  // lista achatada: pai seguida das filhas (arquivadas: mostra só o que está arquivado)
  const linhas: { c: Categoria; sub: boolean }[] = [];
  for (const p of pais) {
    const filhas = doTipo.filter((c) => c.paiId === p.id).sort((a, b) => a.nome.localeCompare(b.nome));
    const mostra = (c: Categoria) => c.arquivada === arquivadas && (!termo || c.nome.toLowerCase().includes(termo));
    const filhasVisiveis = filhas.filter(mostra);
    if (mostra(p) || filhasVisiveis.length) linhas.push({ c: p, sub: false });
    filhasVisiveis.forEach((f) => linhas.push({ c: f, sub: true }));
  }
  // subcategorias cuja pai sumiu
  doTipo
    .filter((c) => c.paiId && !pais.some((p) => p.id === c.paiId) && c.arquivada === arquivadas)
    .forEach((c) => linhas.push({ c, sub: false }));

  const total = linhas.length;
  const paginaAtual = Math.min(pagina, Math.max(0, Math.ceil(total / porPagina) - 1));
  const ini = paginaAtual * porPagina;
  const visiveis = linhas.slice(ini, ini + porPagina);

  function trocarTipo(t: TipoCategoria) {
    setTipo(t);
    setPagina(0);
  }

  function alternarArquivo(c: Categoria) {
    const arquivar = !c.arquivada;
    salvarCategoria({ ...c, arquivada: arquivar });
    // arquivar a pai arquiva as filhas junto
    if (!c.paiId && arquivar) estado.categorias.filter((f) => f.paiId === c.id).forEach((f) => salvarCategoria({ ...f, arquivada: true }));
    aviso(arquivar ? "Categoria arquivada" : "Categoria desarquivada");
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SeletorPilula
            cor={cor}
            rotulo={tipo === "despesa" ? "Categoria de Despesas" : "Categoria de Receitas"}
            opcoes={[
              { id: "despesa", rotulo: "Categoria de Despesas" },
              { id: "receita", rotulo: "Categoria de Receitas" },
            ]}
            onEscolher={(id) => trocarTipo(id as TipoCategoria)}
          />
          {arquivadas && (
            <span className="rounded-full bg-superficie px-3 py-1 text-[12px] text-suave sombra">Arquivadas</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <BotaoRedondo titulo="Nova categoria" cor={cor} onClick={() => setForm({})}>
            <Plus size={18} />
          </BotaoRedondo>
          <BotaoRedondo titulo="Mesclar categorias" onClick={() => setMesclar(true)}>
            <Shuffle size={16} />
          </BotaoRedondo>
          <Busca valor={busca} onChange={(v) => { setBusca(v); setPagina(0); }} placeholder="Buscar categoria" />
          <MenuAcoes
            botao={
              <span className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-superficie sombra hover:brightness-95">
                <MoreVertical size={17} />
              </span>
            }
            itens={[
              arquivadas
                ? { rotulo: "Categorias ativas", icone: <ArchiveRestore size={15} />, onClick: () => { setArquivadas(false); setPagina(0); } }
                : { rotulo: "Categorias arquivadas", icone: <Archive size={15} />, onClick: () => { setArquivadas(true); setPagina(0); } },
            ]}
          />
        </div>
      </div>

      <Card className="overflow-hidden py-2">
        <Tabela
          cabecalho={
            <tr>
              <th className="px-6 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Ícone</th>
              <th className="px-4 py-3 font-medium">Cor</th>
              <th className="px-4 py-3 font-medium">Ações</th>
            </tr>
          }
        >
          {visiveis.map(({ c, sub }) => (
            <tr key={c.id} className="border-b border-linha last:border-0">
              <td className="px-6 py-3">
                <span className={sub ? "flex items-center gap-2 pl-6 text-suave" : ""}>
                  {sub && <CornerDownRight size={13} />}
                  <span className={sub ? "text-texto" : ""}>{c.nome}</span>
                </span>
              </td>
              <td className="px-4 py-3">
                <Icone nome={c.icone} size={17} />
              </td>
              <td className="px-4 py-3">
                <span className="inline-block h-4 w-4 rounded-full" style={{ background: c.cor }} />
              </td>
              <td className="px-4 py-2">
                <div className="flex items-center gap-1 text-suave">
                  <Acao titulo="Detalhes" onClick={() => setDetalhe(c)}><FileText size={15} /></Acao>
                  <Acao titulo="Editar" onClick={() => setForm({ editar: c })}><Pencil size={15} /></Acao>
                  <Acao titulo={c.arquivada ? "Desarquivar" : "Arquivar"} onClick={() => alternarArquivo(c)}>
                    {c.arquivada ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                  </Acao>
                  {!sub && !c.arquivada ? (
                    <button
                      title="Adicionar subcategoria"
                      aria-label="Adicionar subcategoria"
                      onClick={() => setForm({ paiId: c.id })}
                      className="ml-2 flex h-6 w-6 items-center justify-center rounded-full text-white hover:brightness-110"
                      style={{ background: cor }}
                    >
                      <Plus size={15} />
                    </button>
                  ) : (
                    <span className="ml-2 w-6" />
                  )}
                </div>
              </td>
            </tr>
          ))}
          {visiveis.length === 0 && (
            <tr>
              <td colSpan={4} className="px-6 py-10 text-center text-suave">
                {arquivadas ? "Nenhuma categoria arquivada." : termo ? "Nenhuma categoria encontrada." : "Nenhuma categoria cadastrada."}
              </td>
            </tr>
          )}
        </Tabela>
        <div className="flex items-center justify-end gap-6 px-6 py-3 text-[12.5px] text-suave">
          <label className="flex items-center gap-2">
            Linhas por página:
            <select
              value={porPagina}
              onChange={(e) => { setPorPagina(Number(e.target.value)); setPagina(0); }}
              className="bg-transparent text-texto outline-none"
            >
              {POR_PAGINA.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <span>{total ? `${ini + 1}-${Math.min(ini + porPagina, total)} de ${total}` : "0 de 0"}</span>
          <div className="flex gap-1">
            <button aria-label="Página anterior" disabled={paginaAtual === 0} onClick={() => setPagina(paginaAtual - 1)} className="p-1 disabled:opacity-30">
              <ChevronLeft size={18} />
            </button>
            <button aria-label="Próxima página" disabled={ini + porPagina >= total} onClick={() => setPagina(paginaAtual + 1)} className="p-1 disabled:opacity-30">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </Card>

      {form && (
        <ModalCategoria
          inicial={form.editar}
          tipoPadrao={tipo}
          paiPadrao={form.paiId}
          onFechar={() => setForm(null)}
          onSalvar={(c) => {
            salvarCategoria(c);
            setForm(null);
            aviso(form.editar ? "Categoria atualizada" : "Categoria criada");
          }}
          onExcluir={form.editar ? () => { setApagar(form.editar!); setForm(null); } : undefined}
        />
      )}
      {detalhe && <ModalDetalhesCategoria estado={estado} categoria={detalhe} onFechar={() => setDetalhe(null)} />}
      {mesclar && (
        <ModalMesclar
          estado={estado}
          tipo={tipo}
          onFechar={() => setMesclar(false)}
        />
      )}
      <Confirmar
        aberto={!!apagar}
        titulo="Excluir categoria"
        onFechar={() => setApagar(null)}
        onConfirmar={() => {
          if (apagar) removerCategoria(apagar.id);
          aviso("Categoria excluída");
        }}
      >
        {apagar && <TextoApagar categoria={apagar} />}
      </Confirmar>
    </div>
  );
}

function TextoApagar({ categoria }: { categoria: Categoria }) {
  const estado = useEstado();
  const ids = idsDaFamilia(estado.categorias, categoria.id);
  const qtd = qtdTransacoes(estado, ids);
  const filhas = ids.length - 1;
  return (
    <>
      Excluir a categoria <b>{categoria.nome}</b>
      {filhas > 0 && <> e {filhas} subcategoria(s)</>}?{" "}
      {qtd > 0 ? (
        <>
          <b>{qtd} transação(ões)</b> usam essa categoria e vão ficar &quot;Sem categoria&quot;. Se quiser manter o histórico, use{" "}
          <b>Mesclar</b> ou <b>Arquivar</b>.
        </>
      ) : (
        "Nenhuma transação usa essa categoria."
      )}
    </>
  );
}

function Acao({ titulo, onClick, children }: { titulo: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={titulo} aria-label={titulo} onClick={onClick} className="rounded-full p-2 hover:bg-black/5 hover:text-texto">
      {children}
    </button>
  );
}
