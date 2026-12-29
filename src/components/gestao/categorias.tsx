"use client";
// Modais e lógica da tela de Categorias (mesclar, detalhes, criar/editar).
import { useState } from "react";
import { ArrowDown } from "lucide-react";
import type { Categoria, Estado, TipoCategoria } from "@/lib/tipos";
import { useLoja } from "@/lib/store";
import { mesDaTransacao } from "@/lib/calculos";
import { mesAtual, nomeMes, novoId, reais, somarMeses } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import { aviso, Botao, Modal, SelectLinha } from "@/components/ui";
import { CampoTexto, SeletorCor, SeletorIcone } from "./comum";

/** Ids da categoria e das subcategorias dela. */
export function idsDaFamilia(categorias: Categoria[], id: string): string[] {
  return [id, ...categorias.filter((c) => c.paiId === id).map((c) => c.id)];
}

export function qtdTransacoes(estado: Estado, ids: string[]): number {
  return estado.transacoes.filter((t) => t.categoriaId && ids.includes(t.categoriaId)).length;
}

/**
 * Move tudo da categoria `deId` pra `paraId` e apaga a de origem:
 * transações, subcategorias (passam pra destino) e limites de planejamento (somados no destino).
 */
export function mesclarCategorias(deId: string, paraId: string) {
  if (deId === paraId) return;
  useLoja.setState((s) => {
    const destino = s.categorias.find((c) => c.id === paraId);
    if (!destino) return {};
    const novoPai = destino.paiId ?? destino.id;
    const categorias = s.categorias
      .filter((c) => c.id !== deId)
      .map((c) => (c.paiId === deId ? (c.id === novoPai ? { ...c, paiId: undefined } : { ...c, paiId: novoPai }) : c));
    const transacoes = s.transacoes.map((t) => (t.categoriaId === deId ? { ...t, categoriaId: paraId } : t));
    // planejamento: soma o limite da origem no destino do mesmo mês
    let orcamentos = s.orcamentos.filter((o) => o.categoriaId !== deId);
    for (const o of s.orcamentos.filter((x) => x.categoriaId === deId)) {
      const alvo = orcamentos.find((x) => x.mes === o.mes && x.categoriaId === novoPai);
      orcamentos = alvo
        ? orcamentos.map((x) => (x === alvo ? { ...x, valor: x.valor + o.valor } : x))
        : [...orcamentos, { ...o, id: novoId(), categoriaId: novoPai }];
    }
    return { categorias, transacoes, orcamentos };
  });
}

export function ModalCategoria({
  inicial, tipoPadrao, paiPadrao, onFechar, onSalvar, onExcluir,
}: {
  inicial?: Categoria; tipoPadrao: TipoCategoria; paiPadrao?: string; onFechar: () => void; onSalvar: (c: Categoria) => void; onExcluir?: () => void;
}) {
  const categorias = useLoja((s) => s.categorias);
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [tipo, setTipo] = useState<TipoCategoria>(inicial?.tipo ?? tipoPadrao);
  const [paiId, setPaiId] = useState<string>(inicial?.paiId ?? paiPadrao ?? "");
  const pai = categorias.find((c) => c.id === paiId);
  const [cor, setCor] = useState(inicial?.cor ?? pai?.cor ?? (tipoPadrao === "despesa" ? "#E53935" : "#43A047"));
  const [icone, setIcone] = useState(inicial?.icone ?? pai?.icone ?? "outros");
  const [erro, setErro] = useState("");
  const temFilhas = !!inicial && categorias.some((c) => c.paiId === inicial.id);
  const corTipo = tipo === "despesa" ? "#F44336" : "#4CAF50";

  const opcoesPai = [
    { id: "nenhuma", rotulo: "Nenhuma (categoria principal)" },
    ...categorias
      .filter((c) => c.tipo === tipo && !c.paiId && c.id !== inicial?.id && !c.arquivada)
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map((c) => ({ id: c.id, rotulo: c.nome })),
  ];

  function salvar() {
    if (!nome.trim()) return setErro("Dê um nome à categoria");
    onSalvar({
      id: inicial?.id ?? novoId(),
      nome: nome.trim(),
      tipo,
      cor,
      icone,
      paiId: paiId || undefined,
      arquivada: inicial?.arquivada ?? false,
    });
  }

  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo={inicial ? "Editar categoria" : paiPadrao ? "Nova subcategoria" : "Nova categoria"}
      largura={500}
      rodape={
        <div className="flex w-full items-center justify-between">
          <span>{onExcluir && <Botao tipo="texto" cor="#F44336" onClick={onExcluir}>Excluir</Botao>}</span>
          <div className="flex gap-3">
            <Botao tipo="texto" cor={corTipo} onClick={onFechar}>Cancelar</Botao>
            <Botao cor={corTipo} onClick={salvar}>Salvar</Botao>
          </div>
        </div>
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <BolaIcone icone={icone} cor={cor} size={44} />
        <div className="flex-1">
          <CampoTexto rotulo="Nome" valor={nome} onChange={setNome} autoFocus />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label className="block py-1">
          <span className="text-[11.5px] text-suave">Tipo</span>
          <div className="border-b-[1.5px] border-linha py-1.5">
            <SelectLinha<TipoCategoria>
              valor={tipo}
              onChange={(v) => {
                setTipo(v);
                setPaiId("");
              }}
              opcoes={[
                { id: "despesa", rotulo: "Despesa" },
                { id: "receita", rotulo: "Receita" },
              ]}
            />
          </div>
        </label>
        <label className="block py-1">
          <span className="text-[11.5px] text-suave">Categoria-pai</span>
          <div className="border-b-[1.5px] border-linha py-1.5">
            {temFilhas ? (
              <span className="text-[13px] text-suave">Tem subcategorias (fica principal)</span>
            ) : (
              <SelectLinha
                valor={paiId || "nenhuma"}
                onChange={(v) => setPaiId(v === "nenhuma" ? "" : v)}
                opcoes={opcoesPai}
              />
            )}
          </div>
        </label>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-[11.5px] text-suave">Cor</p>
        <SeletorCor valor={cor} onChange={setCor} />
      </div>
      <div className="mt-4">
        <p className="mb-2 text-[11.5px] text-suave">Ícone</p>
        <SeletorIcone valor={icone} onChange={setIcone} cor={cor} />
      </div>
      {erro && <p className="mt-3 text-[12px] text-despesa">{erro}</p>}
    </Modal>
  );
}

export function ModalDetalhesCategoria({ estado, categoria, onFechar }: { estado: Estado; categoria: Categoria; onFechar: () => void }) {
  const ids = idsDaFamilia(estado.categorias, categoria.id);
  const atual = mesAtual();
  const inicio = somarMeses(atual, -11);
  const doCat = estado.transacoes.filter((t) => t.categoriaId && ids.includes(t.categoriaId) && !t.ignorar);
  const noMes = doCat.filter((t) => mesDaTransacao(t) === atual).reduce((s, t) => s + t.valor, 0);
  const em12 = doCat.filter((t) => mesDaTransacao(t) >= inicio && mesDaTransacao(t) <= atual).reduce((s, t) => s + t.valor, 0);
  const cor = categoria.tipo === "despesa" ? "#F44336" : "#4CAF50";
  const verbo = categoria.tipo === "despesa" ? "gasto" : "recebido";

  return (
    <Modal aberto onFechar={onFechar} titulo="Detalhes da categoria" largura={420}>
      <div className="mb-4 flex items-center gap-3">
        <BolaIcone icone={categoria.icone} cor={categoria.cor} size={40} />
        <div>
          <div className="text-[15px] font-medium">{categoria.nome}</div>
          <div className="text-[12px] text-suave">
            {categoria.tipo === "despesa" ? "Despesa" : "Receita"}
            {ids.length > 1 && ` · ${ids.length - 1} subcategoria(s)`}
          </div>
        </div>
      </div>
      <div className="divide-y divide-linha text-[13.5px]">
        <div className="flex justify-between py-2.5">
          <span className="text-suave">Total {verbo} em {nomeMes(atual, false)}</span>
          <b style={{ color: cor }}>{reais(noMes)}</b>
        </div>
        <div className="flex justify-between py-2.5">
          <span className="text-suave">Total {verbo} nos últimos 12 meses</span>
          <b style={{ color: cor }}>{reais(em12)}</b>
        </div>
        <div className="flex justify-between py-2.5">
          <span className="text-suave">Média por mês (12 meses)</span>
          <b>{reais(Math.round(em12 / 12))}</b>
        </div>
        <div className="flex justify-between py-2.5">
          <span className="text-suave">Transações com esta categoria</span>
          <b>{doCat.length}</b>
        </div>
      </div>
    </Modal>
  );
}

export function ModalMesclar({ estado, tipo, onFechar }: { estado: Estado; tipo: TipoCategoria; onFechar: () => void }) {
  const [de, setDe] = useState("");
  const [para, setPara] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const cor = tipo === "despesa" ? "#F44336" : "#4CAF50";
  const lista = estado.categorias.filter((c) => c.tipo === tipo).sort((a, b) => a.nome.localeCompare(b.nome));
  const rotulo = (c: Categoria) => {
    const pai = c.paiId ? estado.categorias.find((x) => x.id === c.paiId)?.nome : "";
    return pai ? `${pai} › ${c.nome}` : c.nome;
  };
  const opcoes = lista.map((c) => ({ id: c.id, rotulo: rotulo(c) }));
  const origem = lista.find((c) => c.id === de);
  const destino = lista.find((c) => c.id === para);
  const qtd = de ? qtdTransacoes(estado, [de]) : 0;
  const filhas = de ? estado.categorias.filter((c) => c.paiId === de).length : 0;

  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo="Mesclar categorias"
      largura={440}
      rodape={
        <>
          <Botao tipo="texto" cor={cor} onClick={onFechar}>Cancelar</Botao>
          {confirmando ? (
            <Botao
              cor={cor}
              onClick={() => {
                mesclarCategorias(de, para);
                aviso("Categorias mescladas");
                onFechar();
              }}
            >
              Confirmar
            </Botao>
          ) : (
            <Botao cor={cor} desativado={!de || !para || de === para} onClick={() => setConfirmando(true)}>Mesclar</Botao>
          )}
        </>
      }
    >
      <p className="mb-3 text-[13px] text-suave">As transações da primeira categoria passam pra segunda, e a primeira é apagada.</p>
      <div className="border-b-[1.5px] border-linha py-2">
        <span className="text-[11.5px] text-suave">Mover de</span>
        <SelectLinha valor={de} onChange={(v) => { setDe(v); setConfirmando(false); }} opcoes={opcoes} placeholder="Escolher categoria" />
      </div>
      <div className="flex justify-center py-2 text-suave"><ArrowDown size={18} /></div>
      <div className="border-b-[1.5px] border-linha py-2">
        <span className="text-[11.5px] text-suave">Para</span>
        <SelectLinha valor={para} onChange={(v) => { setPara(v); setConfirmando(false); }} opcoes={opcoes.filter((o) => o.id !== de)} placeholder="Escolher categoria" />
      </div>
      {confirmando && origem && destino && (
        <p className="mt-4 rounded-lg bg-cabecalho p-3 text-[12.5px]">
          {qtd} transação(ões) de <b>{origem.nome}</b> vão para <b>{destino.nome}</b>
          {filhas > 0 && ` e ${filhas} subcategoria(s) passam para ${destino.paiId ? "a categoria-pai do destino" : destino.nome}`}. A categoria{" "}
          <b>{origem.nome}</b> será apagada. Isso não tem volta.
        </p>
      )}
    </Modal>
  );
}
