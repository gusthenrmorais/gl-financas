"use client";
// Ajuda: perguntas frequentes sobre as regras de cálculo do app.
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Card, cx, TituloPagina } from "@/components/ui";

const PERGUNTAS: { p: string; r: ReactNode }[] = [
  {
    p: "Qual a diferença entre saldo atual e saldo previsto?",
    r: (
      <>
        O <b>saldo atual</b> soma o saldo inicial das contas com tudo que já foi efetivado (pago ou recebido) até hoje. O{" "}
        <b>saldo previsto</b> soma também o que ainda está pendente até o fim do mês escolhido e desconta as faturas de cartão
        que vencem até lá e ainda não foram pagas. Só entram as contas marcadas pra aparecer na soma da tela inicial.
      </>
    ),
  },
  {
    p: "Como funciona a fatura do cartão (fechamento e vencimento)?",
    r: (
      <>
        Cada compra cai na fatura conforme a data: compras feitas <b>antes do dia de fechamento</b> entram na fatura que vence
        logo depois; compras no dia do fechamento ou depois vão pra fatura seguinte. Nos resumos e relatórios, a compra conta no
        mês do <b>vencimento da fatura</b>, e na lista de transações ela aparece no dia do vencimento. O saldo da conta só muda
        quando você paga a fatura.
      </>
    ),
  },
  {
    p: "Parcelado, repetir e fixa: qual usar?",
    r: (
      <>
        <b>Parcelado</b> (cartão) divide o valor total em N parcelas, uma por fatura, com 1/N, 2/N… na descrição.{" "}
        <b>Repetir</b> cria N lançamentos iguais, um por mês, com o valor cheio em cada um. <b>Fixa</b> é pra conta que se
        repete sem data pra acabar (aluguel, internet): o app vai criando os próximos meses sozinho. Ao editar ou apagar
        uma delas, dá pra escolher se muda só esta, esta e as próximas, ou todas.
      </>
    ),
  },
  {
    p: "O que faz \"ignorar transação\"?",
    r: (
      <>
        A transação continua na lista, mas sai das somas do mês, dos gráficos, dos relatórios e do planejamento. Use pra
        coisas que não são gasto de verdade (um reembolso que vai voltar, um valor só pra controle).
      </>
    ),
  },
  {
    p: "Como o planejamento calcula o gasto de cada categoria?",
    r: (
      <>
        Soma as despesas e as compras no cartão do mês (pela fatura), sem as ignoradas. Subcategorias contam dentro da
        categoria-pai. A economia planejada é (receitas do mês − gastos planejados) ÷ receitas do mês.
      </>
    ),
  },
  {
    p: "Onde meus dados ficam guardados?",
    r: (
      <>
        Ficam no próprio navegador (armazenamento local), e, se a sincronização estiver ligada, também na nuvem do app. Limpar
        os dados do navegador apaga tudo que não estiver sincronizado, então baixe um backup de vez em quando em{" "}
        <b>Configurações → Dados e backup</b>.
      </>
    ),
  },
];

export default function Pagina() {
  const [aberta, setAberta] = useState<number | null>(0);
  return (
    <div className="max-w-[860px]">
      <TituloPagina>Ajuda</TituloPagina>
      <Card className="divide-y divide-linha px-6 py-2">
        {PERGUNTAS.map((q, i) => (
          <div key={q.p}>
            <button onClick={() => setAberta(aberta === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-4 text-left">
              <span className="text-[15px] font-medium">{q.p}</span>
              <ChevronDown size={18} className={cx("shrink-0 text-suave transition", aberta === i && "rotate-180")} />
            </button>
            {aberta === i && <p className="pb-4 text-[13.5px] leading-relaxed text-suave">{q.r}</p>}
          </div>
        ))}
      </Card>
    </div>
  );
}
