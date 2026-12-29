"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArrowLeftRight, BarChart3, CircleDollarSign, List, MoreVertical, Pencil, Plus, Scale, Trash2, Wallet } from "lucide-react";
import type { Conta } from "@/lib/tipos";
import { hoje, reais, ultimoDiaDoMes } from "@/lib/formato";
import { saldoAtual, saldoConta, saldoPrevistoMes } from "@/lib/calculos";
import { useLoja } from "@/lib/store";
import { useEstado, useUI } from "@/lib/ui-estado";
import { aviso, BotaoRedondo, Card, CardLateral, Confirmar, MenuAcoes, TituloPagina } from "@/components/ui";
import { FormConta } from "@/components/contas/FormConta";
import { ContasArquivadas, GraficoContas, ReajustarSaldo } from "@/components/contas/ModaisConta";
import { BolaInstituicao, CardNovo, DESPESA, Dica, Paginacao, RECEITA, ROXO, RodapeCard } from "@/components/contas/pecas";

type Aberto =
  | { tipo: "form"; editar?: Conta }
  | { tipo: "reajustar"; contaId?: string }
  | { tipo: "arquivadas" }
  | { tipo: "grafico" }
  | null;

export default function Pagina() {
  const e = useEstado();
  const mes = useLoja((s) => s.mes);
  const abrirForm = useUI((s) => s.abrirForm);
  const salvarConta = useLoja((s) => s.salvarConta);
  const removerConta = useLoja((s) => s.removerConta);
  const router = useRouter();
  const [aberto, setAberto] = useState<Aberto>(null);
  const [excluir, setExcluir] = useState<Conta | null>(null);

  const contas = e.contas.filter((c) => !c.arquivada);
  const fimDoMes = ultimoDiaDoMes(mes);

  return (
    <>
      <TituloPagina
        direita={
          <>
            <BotaoRedondo titulo="Nova conta" cor={ROXO} onClick={() => setAberto({ tipo: "form" })}>
              <Plus size={18} />
            </BotaoRedondo>
            <BotaoRedondo titulo="Gráfico dos saldos" cor={ROXO} onClick={() => setAberto({ tipo: "grafico" })}>
              <BarChart3 size={17} />
            </BotaoRedondo>
            <MenuAcoes
              botao={
                <BotaoRedondo titulo="Mais opções">
                  <MoreVertical size={17} />
                </BotaoRedondo>
              }
              itens={[
                { rotulo: "Contas arquivadas", icone: <Archive size={16} />, onClick: () => setAberto({ tipo: "arquivadas" }) },
                { rotulo: "Transferir entre contas", icone: <ArrowLeftRight size={16} />, onClick: () => abrirForm({ tipo: "transferencia" }) },
                { rotulo: "Reajustar saldo", icone: <Scale size={16} />, onClick: () => setAberto({ tipo: "reajustar" }) },
              ]}
            />
          </>
        }
      >
        Contas
      </TituloPagina>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="grid gap-5 sm:grid-cols-2">
            <CardNovo texto="Nova conta" cor={ROXO} onClick={() => setAberto({ tipo: "form" })} />
            {contas.map((c) => {
              const atual = saldoConta(e, c.id, hoje(), false);
              const previsto = saldoConta(e, c.id, fimDoMes, true);
              return (
                <Card key={c.id} className="flex min-h-[172px] flex-col">
                  <div className="flex items-center gap-3 px-5 pb-2 pt-4">
                    <BolaInstituicao id={c.instituicao} size={26} />
                    <span className="min-w-0 flex-1 truncate font-titulo text-[15.5px] font-bold" title={c.nome}>
                      {c.nome}
                    </span>
                    <MenuAcoes
                      itens={[
                        { rotulo: "Editar", icone: <Pencil size={16} />, onClick: () => setAberto({ tipo: "form", editar: c }) },
                        { rotulo: "Reajustar saldo", icone: <Scale size={16} />, onClick: () => setAberto({ tipo: "reajustar", contaId: c.id }) },
                        { rotulo: "Transferir", icone: <ArrowLeftRight size={16} />, onClick: () => abrirForm({ tipo: "transferencia", padrao: { contaId: c.id } }) },
                        { rotulo: "Ver transações", icone: <List size={16} />, onClick: () => router.push(`/transacoes?conta=${c.id}`) },
                        { rotulo: "Arquivar", icone: <Archive size={16} />, onClick: () => { salvarConta({ ...c, arquivada: true }); aviso("Conta arquivada"); } },
                        { rotulo: "Excluir", icone: <Trash2 size={16} />, perigo: true, onClick: () => setExcluir(c) },
                      ]}
                    />
                  </div>
                  <div className="space-y-2.5 px-5 pb-4 pt-1 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span>Saldo atual</span>
                      <span style={{ color: atual >= 0 ? RECEITA : DESPESA }}>{reais(atual)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        Saldo previsto <Dica texto="Saldo previsto até o fim do mês" />
                      </span>
                      <span style={{ color: previsto >= 0 ? RECEITA : DESPESA }}>{reais(previsto)}</span>
                    </div>
                  </div>
                  <RodapeCard cor={ROXO} onClick={() => abrirForm({ tipo: "despesa", padrao: { contaId: c.id } })}>
                    Adicionar despesa
                  </RodapeCard>
                </Card>
              );
            })}
          </div>
          <Paginacao />
        </div>

        <div className="flex flex-col gap-4">
          <CardLateral titulo="Saldo atual" seta valor={saldoAtual(e)} cor={ROXO} icone={<CircleDollarSign size={20} />} />
          <CardLateral titulo="Saldo previsto" seta valor={saldoPrevistoMes(e, mes)} cor={ROXO} icone={<Wallet size={20} />} />
        </div>
      </div>

      {aberto?.tipo === "form" && <FormConta key={aberto.editar?.id ?? "nova"} editar={aberto.editar} onFechar={() => setAberto(null)} />}
      {aberto?.tipo === "reajustar" && <ReajustarSaldo e={e} contaId={aberto.contaId} onFechar={() => setAberto(null)} />}
      {aberto?.tipo === "arquivadas" && <ContasArquivadas e={e} onFechar={() => setAberto(null)} />}
      {aberto?.tipo === "grafico" && <GraficoContas e={e} onFechar={() => setAberto(null)} />}
      <Confirmar
        aberto={!!excluir}
        titulo="Excluir conta"
        onFechar={() => setExcluir(null)}
        onConfirmar={() => {
          if (excluir) {
            removerConta(excluir.id);
            aviso("Conta excluída");
          }
        }}
      >
        Excluir a conta <b>{excluir?.nome}</b>? Todas as transações dela também serão apagadas. Não dá pra desfazer. Se quiser só
        tirar da tela, use “Arquivar”.
      </Confirmar>
    </>
  );
}
