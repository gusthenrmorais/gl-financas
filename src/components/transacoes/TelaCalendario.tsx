"use client";
// Tela "Calendário": grade do mês com receitas/despesas por dia e os detalhes do dia clicado.
import { useMemo, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { dataDeExibicao } from "@/lib/calculos";
import { DIAS_SEMANA, DIAS_SEMANA_LONGOS, dataExtenso, diaDaSemana, hoje, nomeMes, partes, reais, somarMeses } from "@/lib/formato";
import { descricaoCompleta } from "@/lib/lancamentos";
import { BolaIcone } from "@/lib/icones";
import { Card, cx, TituloPagina, Toggle } from "@/components/ui";
import { diasDaGrade, somasPorDia } from "./logica";
import { COR_VALOR, editar, efetivarComAviso, Situacao, textoConta } from "./pecas";

/** "R$ 1.234,56" → "1.234" quando não cabe; no calendário mostramos sem centavos acima de mil. */
function curto(centavos: number): string {
  return centavos >= 100000 ? reais(Math.round(centavos / 100) * 100).replace(/,00$/, "") : reais(centavos);
}

export function TelaCalendario() {
  const e = useEstado();
  const mesGlobal = useLoja((s) => s.mes);
  const [mes, setMes] = useState(mesGlobal);
  const [pendentes, setPendentes] = useState(false);
  const [dia, setDia] = useState<string | null>(null);

  const grade = useMemo(() => diasDaGrade(mes), [mes]);
  const somas = useMemo(() => somasPorDia(e, grade[0], grade[41], pendentes), [e, grade, pendentes]);
  const doDia = useMemo(
    () =>
      dia
        ? e.transacoes
            .filter((t) => dataDeExibicao(e, t) === dia && (!pendentes || !t.paga))
            .sort((a, b) => a.criadaEm.localeCompare(b.criadaEm))
        : [],
    [e, dia, pendentes],
  );
  const hj = hoje();

  return (
    <div>
      <TituloPagina>Calendário</TituloPagina>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <button aria-label="Mês anterior" onClick={() => setMes(somarMeses(mes, -1))} className="rounded-full p-1 hover:bg-black/5">
              <ChevronLeft size={20} />
            </button>
            <span className="text-[14px] font-medium">
              {nomeMes(mes, false)} {partes(mes + "-01").ano}
            </span>
            <button aria-label="Próximo mês" onClick={() => setMes(somarMeses(mes, 1))} className="rounded-full p-1 hover:bg-black/5">
              <ChevronRight size={20} />
            </button>
          </div>
          <div className="grid grid-cols-7 pb-3 text-center text-[12px] text-suave">
            {DIAS_SEMANA.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 border-l border-t border-linha">
            {grade.map((d) => {
              const fora = d.slice(0, 7) !== mes;
              const s = somas.get(d);
              const escolhido = d === dia;
              return (
                <button
                  key={d}
                  onClick={() => setDia(d)}
                  className={cx(
                    "flex min-h-[64px] flex-col items-center gap-0.5 border-b border-r border-linha px-0.5 pb-1 pt-2 transition hover:bg-black/[0.03]",
                    escolhido && "bg-roxo-claro hover:bg-roxo-claro dark:bg-roxo/20",
                  )}
                >
                  <span
                    className={cx(
                      "text-[13px]",
                      fora && "text-[#bdbdbd]",
                      d === hj && "font-bold text-[#FB8C00]",
                      escolhido && !fora && d !== hj && "font-bold text-roxo",
                    )}
                  >
                    {partes(d).dia}
                  </span>
                  {s && s.receitas > 0 && (
                    <span className={cx("max-w-full truncate text-[9.5px] leading-tight text-receita", fora && "opacity-50")}>{curto(s.receitas)}</span>
                  )}
                  {s && s.despesas > 0 && (
                    <span className={cx("max-w-full truncate text-[9.5px] leading-tight text-despesa", fora && "opacity-50")}>{curto(s.despesas)}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex justify-center gap-5 text-[11.5px] text-suave">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-receita" /> Receitas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-despesa" /> Despesas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FB8C00]" /> Hoje
            </span>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between bg-cabecalho px-5 py-2.5 text-[13px]">
            <Toggle ligado={pendentes} onChange={setPendentes} />
            <span>Somente pendentes</span>
          </div>
          <div className="p-5">
            <h2 className="text-[15px] font-medium">Detalhes</h2>
            {!dia ? (
              <p className="mt-5 text-[13px]">Clique no dia do calendário ao lado para saber os detalhes das despesas ou receitas.</p>
            ) : (
              <>
                <p className="mt-1 text-[13px] text-suave">
                  {DIAS_SEMANA_LONGOS[diaDaSemana(dia)]}, {dataExtenso(dia)}
                </p>
                {doDia.length === 0 ? (
                  <p className="mt-6 text-[13px] text-suave">{pendentes ? "Nenhuma transação pendente neste dia." : "Nenhuma transação neste dia."}</p>
                ) : (
                  <>
                    <div className="mt-4 divide-y divide-linha">
                      {doDia.map((t) => {
                        const cat = e.categorias.find((c) => c.id === t.categoriaId);
                        return (
                          <div key={t.id} className="flex items-center gap-3 py-3">
                            {t.tipo === "transferencia" ? (
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-azul text-white">
                                <ArrowLeftRight size={15} />
                              </span>
                            ) : (
                              <BolaIcone icone={cat?.icone ?? "outros"} cor={cat?.cor ?? "#9E9E9E"} size={32} />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13.5px]">{descricaoCompleta(t)}</div>
                              <div className="truncate text-[12px] text-suave">
                                {t.tipo === "transferencia" ? "Transferência" : cat?.nome ?? "Sem categoria"} · {textoConta(e, t)}
                              </div>
                            </div>
                            <span className="whitespace-nowrap text-[13.5px]" style={{ color: COR_VALOR[t.tipo] }}>
                              {reais(t.valor)}
                            </span>
                            <Situacao t={t} onClick={() => efetivarComAviso(t)} />
                            <button aria-label="Editar" onClick={() => editar(t)} className="rounded-full p-1.5 text-suave hover:bg-black/5">
                              <Pencil size={14} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <ResumoDia e={doDia} />
                  </>
                )}
              </>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function ResumoDia({ e }: { e: { tipo: string; valor: number; ignorar: boolean }[] }) {
  const receitas = e.filter((t) => t.tipo === "receita" && !t.ignorar).reduce((s, t) => s + t.valor, 0);
  const despesas = e.filter((t) => (t.tipo === "despesa" || t.tipo === "cartao") && !t.ignorar).reduce((s, t) => s + t.valor, 0);
  return (
    <div className="mt-3 flex justify-end gap-6 border-t border-linha pt-3 text-[12.5px]">
      <span>
        Receitas <b className="text-receita">{reais(receitas)}</b>
      </span>
      <span>
        Despesas <b className="text-despesa">{reais(despesas)}</b>
      </span>
    </div>
  );
}
