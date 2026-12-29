"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { useEstado } from "@/lib/ui-estado";
import { porCategoria, resumoMes } from "@/lib/calculos";
import { mesAtual, nomeMes, reais, somarMeses } from "@/lib/formato";
import { Card, SeletorMes, TituloPagina } from "@/components/ui";
import { fixasEfetuadas, mediaCategoria, pct, variacao } from "@/components/dashboard/calc";
import {
  IlustracaoBalanco, IlustracaoCategorias, IlustracaoEconomia, IlustracaoFixas,
} from "@/components/dashboard/Ilustracoes";

export default function Pagina() {
  const estado = useEstado();
  const [mes, setMes] = useState(() => somarMeses(mesAtual(), -1));
  const nome = nomeMes(mes, false);

  const r = resumoMes(estado, mes);
  const anterior = resumoMes(estado, somarMeses(mes, -1));
  const varBalanco = variacao(r.balanco, anterior.balanco);
  const fixas = fixasEfetuadas(estado, mes);
  const categorias = porCategoria(estado, mes, "despesa");
  const principal = categorias[0];
  const media = principal ? mediaCategoria(estado, mes, principal.categoriaId) : null;
  const semMovimento = !r.receitas && !r.despesas;

  return (
    <div>
      <TituloPagina>
        <span className="inline-flex items-center gap-2">
          Meu Desempenho
          <span title="Resumo automático do mês a partir das suas receitas e despesas" className="text-roxo">
            <Info size={20} />
          </span>
        </span>
      </TituloPagina>
      <p className="-mt-4 mb-4 text-[13px] text-suave">
        Baseado em seus gastos e receitas, esse é o seu desempenho mensal utilizando o GL Finanças
      </p>

      <SeletorMes mes={mes} onChange={setMes} />

      <div className="mx-auto mt-6 flex max-w-[560px] flex-col gap-8">
        {semMovimento ? (
          <Secao titulo="Economia" ilustracao={<IlustracaoEconomia />}>
            <p>
              Ainda não há receitas nem despesas em <b>{nome}</b>. Lance suas transações pra ver o seu desempenho do mês.
            </p>
          </Secao>
        ) : (
          <>
            <Secao titulo="Economia" ilustracao={<IlustracaoEconomia />}>
              {r.receitas ? (
                <p>
                  Você gastou <Destaque>{pct((r.despesas / r.receitas - 1) * 100)} a {r.despesas > r.receitas ? "mais" : "menos"}</Destaque> que
                  os seus ganhos
                </p>
              ) : (
                <p>
                  Você não teve receitas em {nome} e gastou <Destaque>{reais(r.despesas)}</Destaque>
                </p>
              )}
              <LinkAcao href="/relatorios">Ver projeção de saldo</LinkAcao>
            </Secao>

            <Secao titulo="Balanço mensal" ilustracao={<IlustracaoBalanco />}>
              <p>
                Em {nome}, seu balanço mensal foi de <Destaque>{reais(r.balanco)}</Destaque>
                {varBalanco === null ? (
                  ", e no mês anterior não houve balanço pra comparar"
                ) : (
                  <>
                    , <Destaque>{pct(varBalanco)} a {varBalanco >= 0 ? "mais" : "menos"}</Destaque> que no mês anterior
                  </>
                )}
              </p>
              <LinkAcao href="/relatorios">Ver gráfico de balanço mensal</LinkAcao>
            </Secao>

            <Secao titulo="Despesas fixas" ilustracao={<IlustracaoFixas />}>
              {r.receitas ? (
                <p>
                  Você gastou <Destaque>{pct((fixas / r.receitas) * 100)}</Destaque> das suas receitas em despesas fixas efetuadas
                </p>
              ) : (
                <p>
                  Você pagou <Destaque>{reais(fixas)}</Destaque> em despesas fixas em {nome}
                </p>
              )}
            </Secao>

            <Secao titulo="Categorias" ilustracao={<IlustracaoCategorias />}>
              {principal ? (
                <>
                  <p>
                    Sua categoria mais utilizada neste mês é <Destaque>{principal.nome}</Destaque>.
                  </p>
                  {r.receitas > 0 && (
                    <p className="mt-2">
                      Você gastou <Destaque>{pct((principal.valor / r.receitas) * 100)}</Destaque> da sua receita nessa categoria
                      {media !== null && (
                        <>
                          , seu gasto médio nela é de <Destaque>{pct(media)}</Destaque>*
                        </>
                      )}
                    </p>
                  )}
                  <p className="mt-2 text-[11.5px] text-suave">* O percentual médio considera até os últimos 12 meses gastos na categoria.</p>
                  <LinkAcao href="/relatorios">Ver gráfico de despesa por categoria</LinkAcao>
                  {categorias.length > 1 && (
                    <div className="mt-4">
                      <p className="text-[13px]">Suas outras categorias com mais gastos foram:</p>
                      <ul className="mt-2 flex flex-col gap-1.5">
                        {categorias.slice(1, 4).map((c) => (
                          <li key={c.categoriaId} className="flex items-center gap-2 text-[13px]">
                            <i className="h-2.5 w-2.5 rounded-full" style={{ background: c.cor }} />
                            <span className="flex-1">{c.nome}</span>
                            <b>{r.receitas ? pct((c.valor / r.receitas) * 100) : reais(c.valor)}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <p>Você não teve despesas com categoria em {nome}.</p>
              )}
            </Secao>
          </>
        )}
      </div>
    </div>
  );
}

function Secao({ titulo, ilustracao, children }: { titulo: string; ilustracao: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2.5 text-[20px] font-bold">
        <i className="h-3 w-3 rounded-full bg-roxo" /> {titulo}
      </h2>
      <Card className="relative flex min-h-[200px] flex-col overflow-hidden p-6 sm:flex-row">
        <div className="relative z-10 flex-1 text-[15px] leading-relaxed sm:max-w-[300px]">{children}</div>
        <div className="mt-4 flex shrink-0 justify-end sm:mt-0 sm:self-end">{ilustracao}</div>
      </Card>
    </section>
  );
}

function Destaque({ children }: { children: ReactNode }) {
  return <b className="font-titulo text-[17px]">{children}</b>;
}

function LinkAcao({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mt-4 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-roxo hover:underline">
      {children} <ArrowRight size={14} />
    </Link>
  );
}
