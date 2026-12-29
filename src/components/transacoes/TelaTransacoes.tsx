"use client";
// Tela "Transações": filtro de tipo, busca, gaveta de filtro, menu ⋮, 4 cards e a tabela do mês.
import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowDown, ArrowLeftRight, ArrowUp, CheckCircle2, Download, Filter, Landmark, MoreVertical, Paperclip,
  Pencil, Scale, Search, Trash2, X,
} from "lucide-react";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { saldoAtual, saldoConta, saldoPrevisto } from "@/lib/calculos";
import { dataBR, hoje, nomeMes, partes, reais, somarDias } from "@/lib/formato";
import { descricaoCompleta } from "@/lib/lancamentos";
import { exportarCSV } from "@/lib/importar";
import { BolaIcone } from "@/lib/icones";
import type { Estado, FiltroTransacoes, Transacao } from "@/lib/tipos";
import {
  aviso, BotaoRedondo, Card, CardResumo, Confirmar, cx, Modal, SeletorMes, SeletorPilula, TituloPagina, Toggle, useFora, Vazio,
} from "@/components/ui";
import {
  FILTRO_VAZIO, filtroAtivo, filtrarTransacoes, montarLinhas, OPCOES_TIPO, ordenarLinhas, pendentesVencidas, periodoDoMes,
  totaisDaLista, ultimasDoDia, vencimentoFatura, type Linha, type TipoRapido,
} from "./logica";
import { converter, COR_VALOR, editar, efetivarComAviso, MenuLinha, ModalDeletar, Situacao, textoConta, useAnexar } from "./pecas";
import { EtiquetaAnexo, verAnexo } from "@/components/Anexos";
import { FiltroGaveta } from "./FiltroGaveta";

type Coluna = "situacao" | "data" | "descricao" | "categoria" | "conta" | "valor";
const COLUNAS: { id: Coluna; rotulo: string }[] = [
  { id: "situacao", rotulo: "Situação" },
  { id: "data", rotulo: "Data" },
  { id: "descricao", rotulo: "Descrição" },
  { id: "categoria", rotulo: "Categoria" },
  { id: "conta", rotulo: "Conta" },
  { id: "valor", rotulo: "Valor" },
];
const CHAVE_COLUNAS = "gl-financas-colunas-transacoes";

function lerColunas(): Coluna[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_COLUNAS) ?? "null");
    if (Array.isArray(v)) return v.filter((x) => COLUNAS.some((c) => c.id === x));
  } catch {}
  return COLUNAS.map((c) => c.id);
}

export function TelaTransacoes({ tipoInicial, contaInicial }: { tipoInicial: TipoRapido; contaInicial?: string }) {
  const e = useEstado();
  const mesGlobal = useLoja((s) => s.mes);
  const prefs = e.preferencias;
  const setPreferencias = useLoja((s) => s.setPreferencias);

  const [mes, setMes] = useState(mesGlobal);
  const [tipo, setTipo] = useState<TipoRapido>(tipoInicial);
  const [contaId, setContaId] = useState<string | undefined>(contaInicial);
  const [filtro, setFiltro] = useState<FiltroTransacoes>(FILTRO_VAZIO);
  const [busca, setBusca] = useState("");
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [gaveta, setGaveta] = useState(false);
  const [asc, setAsc] = useState(true);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [deletar, setDeletar] = useState<Transacao | null>(null);
  const [deletarVarias, setDeletarVarias] = useState(false);
  const [recibos, setRecibos] = useState(false);
  const [opcoesVis, setOpcoesVis] = useState(false);
  const [colunas, setColunas] = useState<Coluna[]>(lerColunas);
  const anexar = useAnexar();

  const mesDoPeriodo = periodoDoMes(mes);
  const periodo = { inicio: filtro.de ?? mesDoPeriodo.inicio, fim: filtro.ate ?? mesDoPeriodo.fim };
  const temPeriodo = !!(filtro.de || filtro.ate);

  const itens = useMemo(
    () => filtrarTransacoes(e, { inicio: periodo.inicio, fim: periodo.fim, tipo, contaId, filtro, busca }),
    [e, periodo.inicio, periodo.fim, tipo, contaId, filtro, busca],
  );
  const linhas = useMemo(() => ordenarLinhas(montarLinhas(itens, prefs.agruparPorCartao), asc), [itens, prefs.agruparPorCartao, asc]);
  const fimDoDia = useMemo(() => ultimasDoDia(linhas), [linhas]);
  const totais = totaisDaLista(itens);

  // saldo da conta filtrada (pela URL ou por uma única conta no filtro), senão o geral
  const contaUnica = contaId ?? (filtro.contas.length === 1 && e.contas.some((c) => c.id === filtro.contas[0]) ? filtro.contas[0] : undefined);
  const saldo = contaUnica ? saldoConta(e, contaUnica, hoje(), false) : saldoAtual(e);
  const previstoDoDia = (dia: string) => (contaUnica ? saldoConta(e, contaUnica, dia, true) : saldoPrevisto(e, dia));

  const vencidas = prefs.alertaPendentes ? pendentesVencidas(e, hoje()) : [];
  const idsVisiveis = linhas.flatMap((l) => (l.tipo === "fatura" ? l.ids : [l.id]));
  const selecionadas = idsVisiveis.filter((id) => sel.has(id));
  const tudoMarcado = idsVisiveis.length > 0 && selecionadas.length === idsVisiveis.length;
  const ver = (c: Coluna) => colunas.includes(c);
  const nCols = 2 + colunas.length;

  function trocarMes(m: string) {
    setMes(m);
    setSel(new Set());
    if (temPeriodo) setFiltro((f) => ({ ...f, de: undefined, ate: undefined }));
  }

  function marcar(ids: string[], on: boolean) {
    setSel((s) => {
      const n = new Set(s);
      ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
      return n;
    });
  }

  function salvarColunas(c: Coluna[]) {
    setColunas(c);
    localStorage.setItem(CHAVE_COLUNAS, JSON.stringify(c));
  }

  const rotuloPeriodo = temPeriodo ? `${dataBR(periodo.inicio)} – ${dataBR(periodo.fim)}` : undefined;
  const nomeConta = contaId ? e.contas.find((c) => c.id === contaId)?.nome ?? e.cartoes.find((c) => c.id === contaId)?.nome : undefined;

  return (
    <div>
      <TituloPagina>Transações</TituloPagina>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SeletorPilula rotulo={OPCOES_TIPO.find((o) => o.id === tipo)!.rotulo} opcoes={OPCOES_TIPO} onEscolher={(id) => setTipo(id as TipoRapido)} />
          {nomeConta && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-superficie px-3 py-1.5 text-[12.5px] sombra">
              Conta: <b>{nomeConta}</b>
              <button aria-label="Tirar filtro de conta" onClick={() => setContaId(undefined)} className="text-suave hover:text-texto">
                <X size={13} />
              </button>
            </span>
          )}
          {filtroAtivo(filtro) && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-roxo-claro px-3 py-1.5 text-[12.5px] text-roxo">
              Filtro aplicado
              <button aria-label="Limpar filtros" onClick={() => setFiltro(FILTRO_VAZIO)}>
                <X size={13} />
              </button>
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {buscaAberta && (
            <div className="flex h-10 items-center gap-2 rounded-full bg-superficie px-4 sombra">
              <Search size={15} className="text-suave" />
              <input
                autoFocus
                value={busca}
                onChange={(ev) => setBusca(ev.target.value)}
                placeholder="Buscar descrição, observação ou valor"
                className="w-[240px] bg-transparent text-[13px] outline-none"
              />
              <button
                aria-label="Fechar busca"
                onClick={() => {
                  setBusca("");
                  setBuscaAberta(false);
                }}
                className="text-suave"
              >
                <X size={15} />
              </button>
            </div>
          )}
          {!buscaAberta && (
            <BotaoRedondo titulo="Buscar" onClick={() => setBuscaAberta(true)}>
              <Search size={17} />
            </BotaoRedondo>
          )}
          <BotaoRedondo titulo="Filtrar" onClick={() => setGaveta(true)} cor={filtroAtivo(filtro) ? "#6515DD" : undefined}>
            <Filter size={16} />
          </BotaoRedondo>
          <MenuMais
            agrupar={prefs.agruparPorCartao}
            alerta={prefs.alertaPendentes}
            onRecibos={() => setRecibos(true)}
            onOpcoes={() => setOpcoesVis(true)}
            onAgrupar={(v) => setPreferencias({ agruparPorCartao: v })}
            onAlerta={(v) => setPreferencias({ alertaPendentes: v })}
          />
        </div>
      </div>

      {vencidas.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-[#FFC107] bg-[#FFF8E1] px-5 py-3 text-[13px] text-[#6d4c00]">
          <AlertTriangle size={17} className="text-[#F9A825]" />
          <span className="flex-1">
            Você tem <b>{vencidas.length}</b> {vencidas.length === 1 ? "transação pendente vencida" : "transações pendentes vencidas"}.
          </span>
          <button
            className="text-[12px] font-bold uppercase text-[#b17d00] hover:underline"
            onClick={() => {
              const de = vencidas.reduce((m, t) => (t.data < m ? t.data : m), vencidas[0].data);
              setTipo("todas");
              setFiltro({ ...FILTRO_VAZIO, situacoes: ["pendente"], de, ate: somarDias(hoje(), -1) });
            }}
          >
            Ver pendentes
          </button>
        </div>
      )}

      <div className="-mx-4 mb-6 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 xl:grid-cols-4 [&>*]:min-w-[78%] [&>*]:snap-start sm:[&>*]:min-w-0">
        <CardResumo titulo="Saldo atual" valor={saldo} cor="#4A90E2" icone={<Landmark size={20} />} href="/contas" />
        <CardResumo titulo="Receitas" valor={totais.receitas} cor="#4CAF50" icone={<ArrowUp size={20} />} onClick={() => setTipo("receita")} />
        <CardResumo titulo="Despesas" valor={totais.despesas} cor="#F44336" icone={<ArrowDown size={20} />} onClick={() => setTipo("despesa")} />
        <CardResumo titulo="Balanço mensal" valor={totais.balanco} cor="#2E7D6B" icone={<Scale size={20} />} seta={false} />
      </div>

      <Card className="overflow-hidden pb-4">
        <div className="py-5">
          <SeletorMes mes={mes} onChange={trocarMes} rotulo={rotuloPeriodo} />
        </div>

        {selecionadas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-roxo-claro px-6 py-2.5 text-[13px]">
            <b className="mr-auto text-roxo">
              {selecionadas.length} {selecionadas.length === 1 ? "selecionada" : "selecionadas"}
            </b>
            <BarraBotao
              icone={<CheckCircle2 size={15} />}
              onClick={() => {
                selecionadas.forEach((id) => useLoja.getState().efetivar(id, true));
                aviso("Transações efetivadas com sucesso.");
                setSel(new Set());
              }}
            >
              Efetivar
            </BarraBotao>
            <BarraBotao icone={<Trash2 size={15} />} onClick={() => setDeletarVarias(true)}>
              Deletar
            </BarraBotao>
            <BarraBotao icone={<Download size={15} />} onClick={() => exportarCSV(e, selecionadas)}>
              Exportar
            </BarraBotao>
            <button aria-label="Limpar seleção" onClick={() => setSel(new Set())} className="ml-1 rounded-full p-1 text-suave hover:bg-black/5">
              <X size={15} />
            </button>
          </div>
        )}

        {linhas.length === 0 ? (
          <Vazio titulo={temPeriodo ? "Nenhuma transação neste período" : "Nenhuma transação neste mês"} />
        ) : (
          <>
          <ListaCelular e={e} linhas={linhas} fimDoDia={fimDoDia} previstoDoDia={previstoDoDia} onDeletar={setDeletar} onAnexar={anexar.abrir} />
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-[13px]">
              <thead className="bg-cabecalho text-left text-[12.5px] font-medium">
                <tr className="h-[52px]">
                  <th className="w-[60px] pl-6">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todas"
                      checked={tudoMarcado}
                      onChange={(ev) => marcar(idsVisiveis, ev.target.checked)}
                      className="h-4 w-4 accent-[#6515DD]"
                    />
                  </th>
                  {ver("situacao") && <th className="w-[90px] font-medium">Situação</th>}
                  {ver("data") && (
                    <th className="w-[110px] font-medium">
                      <button onClick={() => setAsc((a) => !a)} className="inline-flex items-center gap-1">
                        Data {asc ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
                      </button>
                    </th>
                  )}
                  {ver("descricao") && <th className="font-medium">Descrição</th>}
                  {ver("categoria") && <th className="font-medium">Categoria</th>}
                  {ver("conta") && <th className="font-medium">Conta</th>}
                  {ver("valor") && <th className="pr-4 text-right font-medium">Valor</th>}
                  <th className="w-[64px] pr-4 text-center font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <LinhaTabela
                    key={l.id}
                    e={e}
                    l={l}
                    ver={ver}
                    marcada={l.tipo === "fatura" ? l.ids.every((id) => sel.has(id)) : sel.has(l.id)}
                    onMarcar={(on) => marcar(l.tipo === "fatura" ? l.ids : [l.id], on)}
                    onDeletar={setDeletar}
                    onAnexar={anexar.abrir}
                    rodape={
                      fimDoDia.has(i) ? (
                        <tr>
                          <td colSpan={nCols} className="pb-3 pt-1 text-center">
                            <span className="inline-block rounded-full bg-[#eeeeee] px-4 py-1.5 text-[12px] text-[#444] dark:bg-white/10 dark:text-white/80">
                              Saldo Previsto Final do Dia <b>{reais(previstoDoDia(l.data))}</b>
                            </span>
                          </td>
                        </tr>
                      ) : null
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>

      {anexar.input}
      {gaveta && <FiltroGaveta e={e} filtro={filtro} periodo={periodo} onAplicar={setFiltro} onFechar={() => setGaveta(false)} />}
      <ModalDeletar key={deletar?.id} t={deletar} onFechar={() => setDeletar(null)} />
      <Confirmar
        aberto={deletarVarias}
        titulo="Deletar transações"
        onFechar={() => setDeletarVarias(false)}
        onConfirmar={() => {
          useLoja.getState().removerVarias(selecionadas);
          aviso(`${selecionadas.length} ${selecionadas.length === 1 ? "transação deletada" : "transações deletadas"} com sucesso.`);
          setSel(new Set());
        }}
      >
        Deletar <b>{selecionadas.length}</b> {selecionadas.length === 1 ? "transação selecionada" : "transações selecionadas"}? Não dá pra desfazer.
      </Confirmar>
      <ModalRecibos aberto={recibos} e={e} onFechar={() => setRecibos(false)} />
      <Modal aberto={opcoesVis} onFechar={() => setOpcoesVis(false)} titulo="Opções de visualização" largura={360}>
        <p className="mb-3 text-[13px] text-suave">Colunas visíveis na tabela</p>
        {COLUNAS.map((c) => (
          <div key={c.id} className="flex items-center justify-between py-2.5 text-[13.5px]">
            {c.rotulo}
            <Toggle
              ligado={ver(c.id)}
              onChange={(on) => salvarColunas(on ? COLUNAS.map((x) => x.id).filter((x) => x === c.id || colunas.includes(x)) : colunas.filter((x) => x !== c.id))}
            />
          </div>
        ))}
      </Modal>
    </div>
  );
}

function MenuMais({
  agrupar, alerta, onRecibos, onOpcoes, onAgrupar, onAlerta,
}: {
  agrupar: boolean;
  alerta: boolean;
  onRecibos: () => void;
  onOpcoes: () => void;
  onAgrupar: (v: boolean) => void;
  onAlerta: (v: boolean) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const ref = useFora<HTMLDivElement>(() => setAberto(false));
  const item = "flex w-full items-center justify-between gap-6 px-4 py-2.5 text-left text-[13px] hover:bg-black/5";
  return (
    <div ref={ref} className="relative">
      <BotaoRedondo titulo="Mais opções" onClick={() => setAberto((a) => !a)}>
        <MoreVertical size={17} />
      </BotaoRedondo>
      {aberto && (
        <div className="absolute right-0 z-40 mt-2 w-[290px] rounded-xl bg-superficie py-1.5 sombra-2">
          <button className={item} onClick={() => { setAberto(false); onRecibos(); }}>Recibos</button>
          <button className={item} onClick={() => { setAberto(false); onOpcoes(); }}>Opções de visualização</button>
          <div className={item}>
            Agrupar por cartão <Toggle ligado={agrupar} onChange={onAgrupar} />
          </div>
          <div className={item}>
            Alerta de transações pendentes <Toggle ligado={alerta} onChange={onAlerta} />
          </div>
        </div>
      )}
    </div>
  );
}

function BarraBotao({ children, icone, onClick }: { children: React.ReactNode; icone: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full bg-superficie px-3.5 py-1.5 text-[12px] font-bold uppercase text-roxo sombra hover:brightness-95">
      {icone} {children}
    </button>
  );
}

/** Celular: lista por dia (ícone, descrição, categoria/conta e valor); tocar abre a edição. */
function ListaCelular({
  e, linhas, fimDoDia, previstoDoDia, onDeletar, onAnexar,
}: {
  e: Estado;
  linhas: Linha[];
  fimDoDia: Set<number>;
  previstoDoDia: (d: string) => number;
  onDeletar: (t: Transacao) => void;
  onAnexar: (t: Transacao) => void;
}) {
  return (
    <ul className="md:hidden">
      {linhas.map((l, i) => {
        const novoDia = i === 0 || linhas[i - 1].data !== l.data;
        const cabecalho = novoDia && (
          <li className="bg-cabecalho px-4 py-2 text-[12px] font-medium text-suave">{dataBR(l.data)}</li>
        );
        const rodape = fimDoDia.has(i) && (
          <li className="pb-3 pt-1 text-center">
            <span className="inline-block rounded-full bg-[#eeeeee] px-3 py-1 text-[11.5px] text-[#444] dark:bg-white/10 dark:text-white/80">
              Previsto no fim do dia <b>{reais(previstoDoDia(l.data))}</b>
            </span>
          </li>
        );
        if (l.tipo === "fatura") {
          const cartao = e.cartoes.find((c) => c.id === l.cartaoId);
          return (
            <Fragment key={l.id}>
              {cabecalho}
              <li className="border-t border-linha">
                <Link href={`/fatura?cartao=${l.cartaoId}&fatura=${l.fatura}`} className="flex items-center gap-3 px-4 py-3 active:bg-black/5">
                  <BolaIcone icone="cartao" cor="#00796B" size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px]">Fatura {nomeMes(l.fatura, false)}/{partes(l.fatura + "-01").ano}</div>
                    <div className="truncate text-[12px] text-suave">{cartao?.nome} · {l.ids.length} {l.ids.length === 1 ? "compra" : "compras"}</div>
                  </div>
                  <span className="whitespace-nowrap text-[14px] font-medium text-despesa">{reais(l.valor)}</span>
                </Link>
              </li>
              {rodape}
            </Fragment>
          );
        }
        const t = l.t;
        const cat = e.categorias.find((c) => c.id === t.categoriaId);
        return (
          <Fragment key={l.id}>
            {cabecalho}
            <li className={cx("flex items-center border-t border-linha", t.ignorar && "opacity-60")}>
              <button onClick={() => editar(t)} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left active:bg-black/5">
                {t.tipo === "transferencia" ? (
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-azul text-white">
                    <ArrowLeftRight size={16} />
                  </span>
                ) : (
                  <BolaIcone icone={cat?.icone ?? "outros"} cor={cat?.cor ?? "#9E9E9E"} size={36} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px]">{descricaoCompleta(t)}</div>
                  <div className="truncate text-[12px] text-suave">
                    {t.tipo === "transferencia" ? "Transferência" : (cat?.nome ?? "Sem categoria")} · {textoConta(e, t)}
                  </div>
                </div>
                <div className="flex flex-col items-end">
                  <span className="whitespace-nowrap text-[14px] font-medium" style={{ color: COR_VALOR[t.tipo] }}>{reais(t.valor)}</span>
                  {!t.paga && <span className="text-[10.5px] text-despesa">pendente</span>}
                </div>
              </button>
              {t.anexos.length > 0 && (
                <button aria-label="Ver anexo" onClick={() => verAnexo(t.anexos[0])} className="p-2.5 text-roxo"><Paperclip size={17} /></button>
              )}
              <div className="px-1">
                <MenuLinha
                  itens={[
                    ...(t.tipo !== "cartao"
                      ? [{ rotulo: t.paga ? "Desefetivar" : "Efetivar", icone: <CheckCircle2 size={15} />, onClick: () => efetivarComAviso(t) }]
                      : []),
                    { rotulo: "Editar", icone: <Pencil size={15} />, onClick: () => editar(t) },
                    ...t.anexos.map((a) => ({ rotulo: `Ver ${a.nome}`, icone: <Paperclip size={15} />, onClick: () => verAnexo(a) })),
                    { rotulo: "Anexar arquivo", icone: <Paperclip size={15} />, onClick: () => onAnexar(t) },
                    { rotulo: "Deletar", icone: <Trash2 size={15} />, onClick: () => onDeletar(t) },
                  ]}
                />
              </div>
            </li>
            {rodape}
          </Fragment>
        );
      })}
    </ul>
  );
}

function LinhaTabela({
  e, l, ver, marcada, onMarcar, onDeletar, onAnexar, rodape,
}: {
  e: Estado;
  l: Linha;
  ver: (c: Coluna) => boolean;
  marcada: boolean;
  onMarcar: (on: boolean) => void;
  onDeletar: (t: Transacao) => void;
  onAnexar: (t: Transacao) => void;
  rodape: React.ReactNode;
}) {
  const celula = "py-3.5 align-top";
  if (l.tipo === "fatura") {
    const cartao = e.cartoes.find((c) => c.id === l.cartaoId);
    const venc = vencimentoFatura(e, l.cartaoId, l.fatura);
    return (
      <>
        <tr className="border-t border-linha">
          <td className={cx(celula, "pl-6")}>
            <input type="checkbox" aria-label="Selecionar" checked={marcada} onChange={(ev) => onMarcar(ev.target.checked)} className="h-4 w-4 accent-[#6515DD]" />
          </td>
          {ver("situacao") && (
            <td className={celula}>
              <Situacao t={{ tipo: "cartao", paga: true }} />
            </td>
          )}
          {ver("data") && <td className={celula}>{dataBR(venc)}</td>}
          {ver("descricao") && (
            <td className={celula}>
              Fatura {nomeMes(l.fatura, false)}/{partes(l.fatura + "-01").ano}
              <div className="text-[11.5px] text-suave">{l.ids.length} {l.ids.length === 1 ? "compra" : "compras"}</div>
            </td>
          )}
          {ver("categoria") && <td className={celula}>—</td>}
          {ver("conta") && <td className={cx(celula, "max-w-[180px] truncate")}>{cartao?.nome ?? "—"}</td>}
          {ver("valor") && <td className={cx(celula, "pr-4 text-right text-despesa")}>{reais(l.valor)}</td>}
          <td className={cx(celula, "pr-4 text-center")}>
            <Link href={`/fatura?cartao=${l.cartaoId}&fatura=${l.fatura}`} className="text-[11.5px] font-bold uppercase text-cartao hover:underline">
              Ver fatura
            </Link>
          </td>
        </tr>
        {rodape}
      </>
    );
  }

  const t = l.t;
  const cat = e.categorias.find((c) => c.id === t.categoriaId);
  const tags = t.tags.map((id) => e.tags.find((x) => x.id === id)).filter(Boolean);
  const podeConverter = t.tipo === "despesa" || t.tipo === "transferencia";
  return (
    <>
      <tr className={cx("border-t border-linha", t.ignorar && "opacity-60")}>
        <td className={cx(celula, "pl-6")}>
          <input type="checkbox" aria-label="Selecionar" checked={marcada} onChange={(ev) => onMarcar(ev.target.checked)} className="h-4 w-4 accent-[#6515DD]" />
        </td>
        {ver("situacao") && (
          <td className={celula}>
            <Situacao t={t} onClick={() => efetivarComAviso(t)} />
          </td>
        )}
        {ver("data") && <td className={celula}>{dataBR(l.data)}</td>}
        {ver("descricao") && (
          <td className={cx(celula, "max-w-[260px]")}>
            <div className="flex items-center gap-1.5">
              <span className="truncate">{descricaoCompleta(t)}</span>
              {t.anexos.length > 0 && (
                <button title="Ver anexo" aria-label="Ver anexo" onClick={() => verAnexo(t.anexos[0])} className="shrink-0 p-1 text-roxo"><Paperclip size={14} /></button>
              )}
            </div>
            {t.tipo === "cartao" && t.data !== l.data && <div className="text-[11px] text-suave">Compra em {dataBR(t.data)}</div>}
          </td>
        )}
        {ver("categoria") && (
          <td className={celula}>
            {t.tipo === "transferencia" ? (
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-azul text-white">
                  <ArrowLeftRight size={12} />
                </span>
                Transferência
              </span>
            ) : (
              <span className="inline-flex max-w-[200px] items-center gap-2">
                <BolaIcone icone={cat?.icone ?? "outros"} cor={cat?.cor ?? "#9E9E9E"} size={24} />
                <span className="truncate">{cat?.nome ?? "Sem categoria"}</span>
              </span>
            )}
            {tags.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {tags.map((tg) => (
                  <span key={tg!.id} className="rounded-full bg-roxo px-2 py-[1px] text-[10.5px] text-white">
                    {tg!.nome}
                  </span>
                ))}
              </div>
            )}
          </td>
        )}
        {ver("conta") && <td className={cx(celula, "max-w-[180px] truncate")}>{textoConta(e, t)}</td>}
        {ver("valor") && (
          <td className={cx(celula, "whitespace-nowrap pr-4 text-right")} style={{ color: COR_VALOR[t.tipo] }}>
            {reais(t.valor)}
          </td>
        )}
        <td className={cx(celula, "pr-4 text-center")}>
          <div className="-mt-1 inline-block">
            <MenuLinha
              itens={[
                ...(t.tipo !== "cartao"
                  ? [{ rotulo: t.paga ? "Desefetivar" : "Efetivar", icone: <CheckCircle2 size={15} />, onClick: () => efetivarComAviso(t) }]
                  : []),
                { rotulo: "Editar", icone: <Pencil size={15} />, onClick: () => editar(t) },
                ...t.anexos.map((a) => ({ rotulo: `Ver ${a.nome}`, icone: <Paperclip size={15} />, onClick: () => verAnexo(a) })),
                    { rotulo: "Anexar arquivo", icone: <Paperclip size={15} />, onClick: () => onAnexar(t) },
                { rotulo: "Deletar", icone: <Trash2 size={15} />, onClick: () => onDeletar(t) },
                ...(podeConverter
                  ? [{ rotulo: t.tipo === "transferencia" ? "Converter em despesa" : "Converter transferência", icone: <ArrowLeftRight size={15} />, onClick: () => converter(e, t) }]
                  : []),
              ]}
            />
          </div>
        </td>
      </tr>
      {rodape}
    </>
  );
}

function ModalRecibos({ aberto, e, onFechar }: { aberto: boolean; e: Estado; onFechar: () => void }) {
  const removerAnexo = (t: Transacao, i: number) => {
    useLoja.getState().editarTransacao(t.id, { anexos: t.anexos.filter((_, j) => j !== i) }, "esta");
    aviso("Anexo removido.");
  };
  const com = e.transacoes.filter((t) => t.anexos.length > 0).sort((a, b) => b.data.localeCompare(a.data));
  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo="Recibos" largura={560}>
      {com.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-suave">Nenhuma transação com arquivo anexado. Use “Anexar arquivo” nas ações da transação.</p>
      ) : (
        <div className="divide-y divide-linha">
          {com.map((t) => (
            <div key={t.id} className="py-3">
              <div className="flex items-center justify-between gap-3 text-[13.5px]">
                <span className="truncate font-medium">{descricaoCompleta(t)}</span>
                <span className="shrink-0" style={{ color: COR_VALOR[t.tipo] }}>{reais(t.valor)}</span>
              </div>
              <div className="text-[12px] text-suave">{dataBR(t.data)} · {textoConta(e, t)}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {t.anexos.map((a, i) => (
                  <EtiquetaAnexo key={i} a={a} onRemover={() => removerAnexo(t, i)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
