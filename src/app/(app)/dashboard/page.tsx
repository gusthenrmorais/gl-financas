"use client";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, CreditCard, Landmark } from "lucide-react";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { resumoMes, saldoAtual } from "@/lib/calculos";
import { CardResumo, TituloPagina } from "@/components/ui";
import { BlocoDashboard } from "@/components/dashboard/Cards";

export default function Pagina() {
  const estado = useEstado();
  const mes = useLoja((s) => s.mes);
  const r = resumoMes(estado, mes);
  const { cardsEsquerda, cardsDireita } = estado.preferencias;

  return (
    <div>
      <TituloPagina>Dashboard</TituloPagina>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CardResumo titulo="Saldo atual" valor={saldoAtual(estado)} cor="#4A90E2" icone={<Landmark size={20} />} href="/contas" />
        <CardResumo titulo="Receitas" valor={r.receitas} cor="#4CAF50" icone={<ArrowUp size={20} />} href="/transacoes?tipo=receita" />
        <CardResumo titulo="Despesas" valor={r.despesas} cor="#F44336" icone={<ArrowDown size={20} />} href="/transacoes?tipo=despesa" />
        <CardResumo titulo="Cartão de crédito" valor={r.cartao} cor="#2E7D6B" icone={<CreditCard size={20} />} href="/cartoes" />
      </div>

      <Link href="/desempenho" className="mt-5 inline-flex items-center gap-2 px-1 text-[13px] text-roxo hover:underline">
        Meu Desempenho <ArrowRight size={15} />
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          {cardsEsquerda.map((c) => (
            <BlocoDashboard key={c} tipo={c} estado={estado} mes={mes} />
          ))}
        </div>
        <div className="flex flex-col gap-6">
          {cardsDireita.map((c) => (
            <BlocoDashboard key={c} tipo={c} estado={estado} mes={mes} />
          ))}
        </div>
      </div>

      {!cardsEsquerda.length && !cardsDireita.length && (
        <p className="mt-4 text-center text-[13px] text-suave">Nenhum card escolhido pra tela inicial.</p>
      )}

      <div className="mt-8 flex justify-center">
        <Link
          href="/configuracoes?aba=dashboard"
          className="rounded-full px-5 py-2.5 text-[12.5px] font-bold uppercase tracking-wide text-roxo hover:bg-black/5"
        >
          Gerenciar tela inicial
        </Link>
      </div>
    </div>
  );
}
