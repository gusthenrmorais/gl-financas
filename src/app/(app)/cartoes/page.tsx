"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, CircleDollarSign, CreditCard, FileText, MoreVertical, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import type { Cartao } from "@/lib/tipos";
import { dataExtenso, reais } from "@/lib/formato";
import { datasFatura, limiteDisponivel, limiteUsado, statusFatura, totalFatura } from "@/lib/calculos";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { aviso, BotaoRedondo, Card, CardLateral, cx, MenuAcoes, TituloPagina } from "@/components/ui";
import { CardNovo, DESPESA, IconeBandeira, RodapeCard, ROTULO_STATUS, statusVisivel, VERDE_CARTAO } from "@/components/contas/pecas";
import { CartoesArquivados, ConfirmarExcluirCartao, FormCartao, PagarFatura } from "@/components/contas/ModaisCartao";
import { faturaDaAba, type Aba } from "@/components/contas/faturas";

type Aberto = { tipo: "form"; editar?: Cartao } | { tipo: "pagar"; cartao: Cartao; fatura: string } | { tipo: "arquivados" } | null;

export default function Pagina() {
  const e = useEstado();
  const router = useRouter();
  const salvarCartao = useLoja((s) => s.salvarCartao);
  const removerCartao = useLoja((s) => s.removerCartao);
  const [aba, setAba] = useState<Aba>("abertas");
  const [aberto, setAberto] = useState<Aberto>(null);
  const [excluir, setExcluir] = useState<Cartao | null>(null);

  const itens = e.cartoes
    .filter((c) => !c.arquivado)
    .map((c) => {
      const fatura = faturaDaAba(e, c, aba);
      return { c, fatura, total: totalFatura(e, c.id, fatura), status: statusVisivel(e, c, fatura), vazia: statusFatura(e, c, fatura) === "vazia" };
    });

  const aVencer = itens.filter((i) => i.status !== "paga" && !i.vazia).map((i) => datasFatura(i.c, i.fatura).vencimento).sort();
  const proximo = aVencer[0] ?? itens.map((i) => datasFatura(i.c, i.fatura).vencimento).sort()[0];
  const disponivel = itens.reduce((s, i) => s + limiteDisponivel(e, i.c), 0);
  const valorTotal = itens.reduce((s, i) => s + i.total, 0);

  const verFatura = (c: Cartao, f: string) => router.push(`/fatura?cartao=${c.id}&fatura=${f}`);

  return (
    <>
      <TituloPagina
        direita={
          <>
            <div className="flex rounded-full bg-superficie p-1 sombra">
              {(["abertas", "fechadas"] as Aba[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAba(a)}
                  className={cx("rounded-full px-5 py-2 text-[12px] font-bold transition", aba !== a && "text-suave hover:bg-black/5")}
                  style={aba === a ? { background: VERDE_CARTAO, color: "#fff" } : undefined}
                >
                  {a === "abertas" ? "Faturas abertas" : "Faturas fechadas"}
                </button>
              ))}
            </div>
            <BotaoRedondo titulo="Novo cartão de crédito" cor={VERDE_CARTAO} onClick={() => setAberto({ tipo: "form" })}>
              <Plus size={18} />
            </BotaoRedondo>
            <MenuAcoes
              botao={
                <BotaoRedondo titulo="Mais opções">
                  <MoreVertical size={17} />
                </BotaoRedondo>
              }
              itens={[{ rotulo: "Cartões arquivados", icone: <Archive size={16} />, onClick: () => setAberto({ tipo: "arquivados" }) }]}
            />
          </>
        }
      >
        Cartões de crédito
      </TituloPagina>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid content-start gap-5 sm:grid-cols-2">
          <CardNovo texto="Novo cartão de crédito" cor={VERDE_CARTAO} onClick={() => setAberto({ tipo: "form" })} />
          {itens.map(({ c, fatura, total, status, vazia }) => {
            const usado = limiteUsado(e, c.id);
            const pct = c.limite > 0 ? Math.min(100, Math.round((usado / c.limite) * 100)) : usado > 0 ? 100 : 0;
            return (
              <Card key={c.id} className="flex flex-col transition hover:brightness-[0.99]" onClick={() => verFatura(c, fatura)}>
                <div className="flex items-center gap-3 px-5 pb-2 pt-4">
                  <IconeBandeira bandeira={c.bandeira} />
                  <span className="min-w-0 flex-1 truncate font-titulo text-[15.5px] font-bold" title={c.nome}>
                    {c.nome}
                  </span>
                  <div onClick={(ev) => ev.stopPropagation()}>
                    <MenuAcoes
                      itens={[
                        { rotulo: "Editar", icone: <Pencil size={16} />, onClick: () => setAberto({ tipo: "form", editar: c }) },
                        { rotulo: "Ver fatura", icone: <FileText size={16} />, onClick: () => verFatura(c, fatura) },
                        { rotulo: "Arquivar", icone: <Archive size={16} />, onClick: () => { salvarCartao({ ...c, arquivado: true }); aviso("Cartão arquivado"); } },
                        { rotulo: "Excluir", icone: <Trash2 size={16} />, perigo: true, onClick: () => setExcluir(c) },
                      ]}
                    />
                  </div>
                </div>
                <div className="px-5 pb-4 text-[13px]">
                  <p className="mb-2 font-bold">{ROTULO_STATUS[status]}</p>
                  <div className="flex items-center justify-between py-1">
                    <span>Valor total</span>
                    <span style={{ color: DESPESA }}>{reais(total)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span>Vence em</span>
                    <span>{dataExtenso(datasFatura(c, fatura).vencimento)}</span>
                  </div>
                  <p className="mt-3 text-[11px] text-suave">
                    {reais(usado)} de {reais(c.limite)}
                  </p>
                  <div className="mt-1 h-[14px] overflow-hidden rounded-full bg-[#e0e0e0]">
                    <div
                      className="flex h-full items-center justify-end rounded-full pr-1.5 text-[9px] font-bold text-white transition-all"
                      style={{ width: `${Math.max(pct, pct > 0 ? 12 : 0)}%`, background: VERDE_CARTAO }}
                    >
                      {pct > 0 && `${pct}%`}
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] text-suave">Limite Disponível {reais(limiteDisponivel(e, c))}</p>
                </div>
                <RodapeCard cor={VERDE_CARTAO} desativado={vazia} onClick={() => setAberto({ tipo: "pagar", cartao: c, fatura })}>
                  {status === "paga" ? "Fatura paga" : "Pagar fatura"}
                </RodapeCard>
              </Card>
            );
          })}
        </div>

        <div className="flex flex-col gap-4">
          <CardLateral
            titulo="Sua próxima fatura vence em"
            texto={proximo ? dataExtenso(proximo) : "—"}
            cor={VERDE_CARTAO}
            icone={<CreditCard size={19} />}
          />
          <CardLateral titulo="Limite Disponível" valor={disponivel} cor={VERDE_CARTAO} icone={<CircleDollarSign size={20} />} />
          <CardLateral titulo="Valor total" valor={valorTotal} cor={VERDE_CARTAO} icone={<Wallet size={19} />} />
        </div>
      </div>

      {aberto?.tipo === "form" && <FormCartao key={aberto.editar?.id ?? "novo"} e={e} editar={aberto.editar} onFechar={() => setAberto(null)} />}
      {aberto?.tipo === "pagar" && <PagarFatura e={e} cartao={aberto.cartao} fatura={aberto.fatura} onFechar={() => setAberto(null)} />}
      {aberto?.tipo === "arquivados" && <CartoesArquivados e={e} onFechar={() => setAberto(null)} />}
      <ConfirmarExcluirCartao cartao={excluir} onFechar={() => setExcluir(null)} onConfirmar={(id) => removerCartao(id)} />
    </>
  );
}
