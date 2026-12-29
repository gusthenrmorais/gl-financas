"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlignLeft, ArrowLeft, ArrowUp, CalendarCheck, CalendarDays, CheckCheck, CircleDollarSign, CreditCard, FileText,
  MoreVertical, Pencil, Plus, Search, Trash2, Undo2, X,
} from "lucide-react";
import type { Transacao } from "@/lib/tipos";
import { dataBR, reais } from "@/lib/formato";
import { datasFatura, faturaAtual, pagoFatura, totalFatura, transacoesDaFatura } from "@/lib/calculos";
import { descricaoCompleta } from "@/lib/lancamentos";
import { BolaIcone } from "@/lib/icones";
import { useLoja, type Escopo } from "@/lib/store";
import { useEstado, useUI } from "@/lib/ui-estado";
import { aviso, BotaoRedondo, Card, CardLateral, Confirmar, MenuAcoes, SeletorMes, SeletorPilula, Tabela, Vazio } from "@/components/ui";
import { DESPESA, diaEMes, ROTULO_STATUS, statusVisivel, VERDE_CARTAO } from "@/components/contas/pecas";
import { FormCartao, PagarFatura } from "@/components/contas/ModaisCartao";
import { DetalhesCompra } from "@/components/contas/DetalhesCompra";

export default function Pagina() {
  return (
    <Suspense fallback={null}>
      <Fatura />
    </Suspense>
  );
}

function Fatura() {
  const e = useEstado();
  const router = useRouter();
  const params = useSearchParams();
  const abrirForm = useUI((s) => s.abrirForm);
  const removerTransacao = useLoja((s) => s.removerTransacao);
  const removerPagamento = useLoja((s) => s.removerPagamento);

  const [modal, setModal] = useState<"pagar" | "editar" | null>(null);
  const [detalhes, setDetalhes] = useState<Transacao | null>(null);
  const [apagar, setApagar] = useState<Transacao | null>(null);
  const [escopo, setEscopo] = useState<Escopo>("esta");
  const [busca, setBusca] = useState<string | null>(null);
  const [crescente, setCrescente] = useState(true);

  const ativos = e.cartoes.filter((c) => !c.arquivado);
  const cartao = e.cartoes.find((c) => c.id === params.get("cartao")) ?? ativos[0];

  if (!cartao) {
    return (
      <Card className="mt-4">
        <Vazio
          titulo="Nenhum cartão de crédito"
          texto="Cadastre um cartão pra ver as faturas."
          acao={
            <button onClick={() => router.push("/cartoes")} className="text-[13px] font-bold uppercase" style={{ color: VERDE_CARTAO }}>
              Ir para cartões
            </button>
          }
        />
      </Card>
    );
  }

  const paramFatura = params.get("fatura");
  const fatura = paramFatura && /^\d{4}-\d{2}$/.test(paramFatura) ? paramFatura : faturaAtual(e, cartao);
  const ir = (cartaoId: string, f: string) => router.replace(`/fatura?cartao=${cartaoId}&fatura=${f}`);

  const total = totalFatura(e, cartao.id, fatura);
  const pago = pagoFatura(e, cartao.id, fatura);
  const status = statusVisivel(e, cartao, fatura);
  const { fechamento, vencimento } = datasFatura(cartao, fatura);
  const pagamentos = e.pagamentosFatura.filter((p) => p.cartaoId === cartao.id && p.fatura === fatura);

  const termo = (busca ?? "").trim().toLowerCase();
  let lista = transacoesDaFatura(e, cartao.id, fatura);
  if (termo) {
    lista = lista.filter((t) => {
      const cat = e.categorias.find((c) => c.id === t.categoriaId)?.nome ?? "";
      return descricaoCompleta(t).toLowerCase().includes(termo) || cat.toLowerCase().includes(termo);
    });
  }
  if (!crescente) lista = [...lista].reverse();

  function desfazerPagamentos() {
    pagamentos.forEach((p) => removerPagamento(p.id));
    aviso(pagamentos.length > 1 ? "Pagamentos desfeitos" : "Pagamento desfeito");
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <button onClick={() => router.push("/cartoes")} aria-label="Voltar" className="rounded-full p-1.5 text-suave hover:bg-black/5">
            <ArrowLeft size={20} />
          </button>
          <div className="max-w-[calc(100vw-110px)] sm:max-w-[320px] [&_button]:max-w-full [&_button]:truncate">
            <SeletorPilula
              rotulo={`Cartão:${cartao.nome}`}
              cor={VERDE_CARTAO}
              opcoes={ativos.map((c) => ({ id: c.id, rotulo: c.nome }))}
              onEscolher={(id) => ir(id, fatura)}
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          {busca !== null && (
            <div className="flex items-center gap-2 rounded-full bg-superficie px-4 py-2 sombra">
              <Search size={15} className="text-suave" />
              <input autoFocus value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar nesta fatura" className="w-[170px] bg-transparent text-[13px] outline-none" />
              <button aria-label="Fechar busca" onClick={() => setBusca(null)} className="text-suave">
                <X size={14} />
              </button>
            </div>
          )}
          <BotaoRedondo titulo="Nova despesa cartão" cor={VERDE_CARTAO} onClick={() => abrirForm({ tipo: "cartao", padrao: { cartaoId: cartao.id, fatura } })}>
            <Plus size={18} />
          </BotaoRedondo>
          <BotaoRedondo titulo="Pagar fatura" cor={VERDE_CARTAO} onClick={() => setModal("pagar")}>
            <CheckCheck size={18} />
          </BotaoRedondo>
          {busca === null && (
            <BotaoRedondo titulo="Buscar" onClick={() => setBusca("")}>
              <Search size={17} />
            </BotaoRedondo>
          )}
          <MenuAcoes
            botao={
              <BotaoRedondo titulo="Mais opções">
                <MoreVertical size={17} />
              </BotaoRedondo>
            }
            itens={[
              { rotulo: "Editar cartão", icone: <Pencil size={16} />, onClick: () => setModal("editar") },
              ...(pagamentos.length
                ? [{ rotulo: "Reabrir fatura (desfazer pagamento)", icone: <Undo2 size={16} />, onClick: desfazerPagamentos }]
                : []),
            ]}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="overflow-hidden py-4">
          <div className="mb-3">
            <SeletorMes mes={fatura} onChange={(m) => ir(cartao.id, m)} cor={VERDE_CARTAO} />
          </div>
          {!lista.length ? (
            <Vazio titulo={termo ? "Nada encontrado nesta fatura" : "Nenhuma despesa nesta fatura"} />
          ) : (
            <>
            <ul className="md:hidden">
              {lista.map((t) => {
                const cat = e.categorias.find((c) => c.id === t.categoriaId);
                return (
                  <li key={t.id} className="flex items-center border-t border-linha">
                    <button onClick={() => setDetalhes(t)} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left active:bg-black/5">
                      <BolaIcone icone={cat?.icone ?? "cartao"} cor={cat?.cor ?? VERDE_CARTAO} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className={t.ignorar ? "truncate text-[14px] text-suave line-through" : "truncate text-[14px]"}>{descricaoCompleta(t)}</div>
                        <div className="truncate text-[12px] text-suave">{dataBR(t.data)} · {cat?.nome ?? "Sem categoria"}</div>
                      </div>
                      <span className="whitespace-nowrap text-[14px] font-medium" style={{ color: DESPESA }}>{reais(t.valor)}</span>
                    </button>
                    <div className="px-1">
                      <MenuAcoes
                        itens={[
                          { rotulo: "Detalhes", icone: <AlignLeft size={15} />, onClick: () => setDetalhes(t) },
                          { rotulo: "Editar", icone: <Pencil size={15} />, onClick: () => abrirForm({ tipo: "cartao", editar: t }) },
                          { rotulo: "Deletar", icone: <Trash2 size={15} />, perigo: true, onClick: () => { setEscopo("esta"); setApagar(t); } },
                        ]}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block">
            <Tabela
              cabecalho={
                <tr>
                  <th className="px-5 py-3 font-medium">Situação</th>
                  <th className="px-3 py-3 font-medium">
                    <button onClick={() => setCrescente((c) => !c)} className="flex items-center gap-1">
                      Data <ArrowUp size={13} className={crescente ? "" : "rotate-180"} />
                    </button>
                  </th>
                  <th className="px-3 py-3 font-medium">Descrição</th>
                  <th className="px-3 py-3 font-medium">Categoria</th>
                  <th className="px-3 py-3 font-medium">Valor</th>
                  <th className="px-5 py-3 text-center font-medium">Ações</th>
                </tr>
              }
            >
              {lista.map((t) => {
                const cat = e.categorias.find((c) => c.id === t.categoriaId);
                return (
                  <tr key={t.id} className="border-b border-linha last:border-0">
                    <td className="px-5 py-4">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full" style={{ background: VERDE_CARTAO }} title="Compra no cartão">
                        <CreditCard size={13} color="#fff" />
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4">{dataBR(t.data)}</td>
                    <td className="max-w-[220px] px-3 py-4">
                      <span className={t.ignorar ? "text-suave line-through" : ""}>{descricaoCompleta(t)}</span>
                    </td>
                    <td className="max-w-[180px] px-3 py-4">
                      {cat ? (
                        <span className="flex items-center gap-2">
                          <BolaIcone icone={cat.icone} cor={cat.cor} size={22} />
                          <span className="truncate" title={cat.nome}>{cat.nome}</span>
                        </span>
                      ) : (
                        <span className="text-suave">Sem categoria</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4" style={{ color: DESPESA }}>{reais(t.valor)}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-center gap-1 text-suave">
                        <button title="Detalhes" onClick={() => setDetalhes(t)} className="rounded-full p-1.5 hover:bg-black/5">
                          <AlignLeft size={15} />
                        </button>
                        <button title="Editar" onClick={() => abrirForm({ tipo: "cartao", editar: t })} className="rounded-full p-1.5 hover:bg-black/5">
                          <Pencil size={15} />
                        </button>
                        <button title="Deletar" onClick={() => { setEscopo("esta"); setApagar(t); }} className="rounded-full p-1.5 hover:bg-black/5 hover:text-despesa">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Tabela>
            </div>
            </>
          )}
        </Card>

        <div className="order-first -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:order-none lg:mx-0 lg:flex-col lg:gap-4 lg:overflow-visible lg:px-0 [&>*]:min-w-[70%] [&>*]:snap-start sm:[&>*]:min-w-[45%] lg:[&>*]:min-w-0">
          <CardLateral titulo="Valor da fatura" valor={total} cor={VERDE_CARTAO} icone={<CircleDollarSign size={20} />} />
          {pago > 0 && pago < total && <CardLateral titulo="Falta pagar" valor={total - pago} cor={VERDE_CARTAO} icone={<CheckCheck size={19} />} />}
          <CardLateral titulo="Status" texto={ROTULO_STATUS[status]} cor={VERDE_CARTAO} icone={<FileText size={19} />} />
          <CardLateral titulo="Dia de fechamento" texto={diaEMes(fechamento)} cor={VERDE_CARTAO} icone={<CalendarDays size={19} />} />
          <CardLateral titulo="Data vencimento" texto={diaEMes(vencimento)} cor={VERDE_CARTAO} icone={<CalendarCheck size={19} />} />
        </div>
      </div>

      {modal === "pagar" && <PagarFatura e={e} cartao={cartao} fatura={fatura} onFechar={() => setModal(null)} />}
      {modal === "editar" && <FormCartao e={e} editar={cartao} onFechar={() => setModal(null)} />}
      {detalhes && <DetalhesCompra e={e} t={detalhes} onFechar={() => setDetalhes(null)} />}
      <Confirmar
        aberto={!!apagar}
        titulo="Deletar despesa"
        onFechar={() => setApagar(null)}
        onConfirmar={() => {
          if (apagar) {
            removerTransacao(apagar.id, escopo);
            aviso("Despesa deletada");
          }
        }}
      >
        {apagar && (
          <>
            <p>
              Deletar <b>{descricaoCompleta(apagar)}</b> de <b style={{ color: DESPESA }}>{reais(apagar.valor)}</b>?
            </p>
            {apagar.grupoId && (
              <div className="mt-4 flex flex-col gap-2">
                {(["esta", "proximas", "todas"] as Escopo[]).map((op) => (
                  <label key={op} className="flex items-center gap-2">
                    <input type="radio" checked={escopo === op} onChange={() => setEscopo(op)} style={{ accentColor: DESPESA }} />
                    {op === "esta" ? "Somente esta" : op === "proximas" ? "Esta e as próximas" : "Todas (inclusive as anteriores)"}
                  </label>
                ))}
              </div>
            )}
          </>
        )}
      </Confirmar>
    </>
  );
}
