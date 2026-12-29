"use client";
// Relatórios: pizza (categorias/contas/saldos), linha (despesas no tempo) e barras (balanço, fluxo, dia da semana).
import { useMemo, useState } from "react";
import { Activity, BarChart3, ChevronDown, Filter, PieChart as IconePizza } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { balancoMeses } from "@/lib/calculos";
import { DIAS_SEMANA, DIAS_SEMANA_LONGOS, MESES_CURTOS, nomeMes, partes, porcentagem, reais, somarMeses } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import { BotaoRedondo, Card, MenuAcoes, SeletorMes, TituloPagina } from "@/components/ui";
import { AbasLargas, SeletorPasso } from "@/components/gestao/comum";
import { ModalFiltroRelatorio } from "@/components/gestao/FiltroRelatorio";
import {
  aplicarFiltro, despesasDoMesPorDia, despesasDoMesPorSemana, despesasPorAno, despesasPorDiaDaSemana, fatias, fluxoDeCaixaAnual,
  inicioSemestre, type FiltroRelatorio, type TipoPizza,
} from "@/components/gestao/relatorios-calc";

type Aba = "pizza" | "linha" | "barras";
type TipoLinha = "mes" | "semana" | "ano";
type TipoBarras = "balanco" | "fluxo" | "diaSemana";

const OPCOES = {
  pizza: [
    { id: "despCat", rotulo: "Despesas por categorias" },
    { id: "despConta", rotulo: "Despesas por contas" },
    { id: "recCat", rotulo: "Receitas por categorias" },
    { id: "recConta", rotulo: "Receitas por contas" },
    { id: "saldos", rotulo: "Saldos por conta" },
  ],
  linha: [
    { id: "mes", rotulo: "Despesas do mês" },
    { id: "semana", rotulo: "Despesas da semana" },
    { id: "ano", rotulo: "Despesas por ano" },
  ],
  barras: [
    { id: "balanco", rotulo: "Balanço mensal" },
    { id: "fluxo", rotulo: "Fluxo de caixa anual" },
    { id: "diaSemana", rotulo: "Despesas x dia da semana" },
  ],
} as const;

const VERDE = "#4CAF50";
const VERMELHO = "#F44336";
const ROXO = "#6515DD";

/** Eixo: "R$ 4mil", "R$ 500". */
function eixo(v: number) {
  const r = v / 100;
  if (Math.abs(r) >= 1000) return `R$ ${(r / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}mil`;
  return `R$ ${r.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

const mesCurto = (m: string) => `${MESES_CURTOS[partes(m + "-01").mes - 1]} ${String(partes(m + "-01").ano).slice(2)}`;
/** Sem dados o eixo não fica "R$ 0" repetido; com saldo negativo (fluxo) acompanha o mínimo. */
const DOMINIO: [(m: number) => number, (m: number) => number] = [(m) => Math.min(0, m), (m) => Math.max(m, 10000)];
const tooltipValor = (v: unknown) => reais(Number(v));

export default function Pagina() {
  const estadoBruto = useEstado();
  const mesGlobal = useLoja((s) => s.mes);
  const [aba, setAba] = useState<Aba>("pizza");
  const [tipoPizza, setTipoPizza] = useState<TipoPizza>("despCat");
  const [tipoLinha, setTipoLinha] = useState<TipoLinha>("mes");
  const [tipoBarras, setTipoBarras] = useState<TipoBarras>("balanco");
  const [mes, setMes] = useState(mesGlobal);
  const [filtro, setFiltro] = useState<FiltroRelatorio>({ contas: [], categorias: [] });
  const [filtrando, setFiltrando] = useState(false);

  const estado = useMemo(() => aplicarFiltro(estadoBruto, filtro), [estadoBruto, filtro]);
  const ano = partes(mes + "-01").ano;

  const tipoAtual = aba === "pizza" ? tipoPizza : aba === "linha" ? tipoLinha : tipoBarras;
  const rotuloAtual = OPCOES[aba].find((o) => o.id === tipoAtual)?.rotulo ?? "";
  const qtdFiltro = filtro.contas.length + filtro.categorias.length;
  const corSeletor = aba === "linha" ? VERMELHO : ROXO;

  function escolherTipo(id: string) {
    if (aba === "pizza") setTipoPizza(id as TipoPizza);
    else if (aba === "linha") setTipoLinha(id as TipoLinha);
    else setTipoBarras(id as TipoBarras);
  }

  // seletor de período de cada relatório
  let seletor;
  if ((aba === "linha" && tipoLinha === "ano") || (aba === "barras" && tipoBarras === "fluxo")) {
    seletor = <SeletorPasso cor={corSeletor} rotulo={<b>{ano}</b>} onAnterior={() => setMes(somarMeses(mes, -12))} onProximo={() => setMes(somarMeses(mes, 12))} />;
  } else if (aba === "barras" && tipoBarras === "balanco") {
    const ini = inicioSemestre(mes);
    seletor = (
      <SeletorPasso
        rotulo={`${mesCurto(ini)} – ${mesCurto(somarMeses(ini, 5))}`}
        onAnterior={() => setMes(somarMeses(ini, -6))}
        onProximo={() => setMes(somarMeses(ini, 6))}
      />
    );
  } else {
    seletor = <SeletorMes mes={mes} onChange={setMes} cor={corSeletor} />;
  }

  return (
    <div>
      <TituloPagina>Relatórios</TituloPagina>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <AbasLargas
          className="w-full max-w-[330px]"
          ativa={aba}
          onChange={setAba}
          abas={[
            { id: "pizza", titulo: "Gráficos de pizza", rotulo: <IconePizza size={17} /> },
            { id: "linha", titulo: "Gráficos de linha", rotulo: <Activity size={17} /> },
            { id: "barras", titulo: "Gráficos de barras", rotulo: <BarChart3 size={17} /> },
          ]}
        />
        <div className="flex items-center gap-3">
          <MenuAcoes
            botao={
              <button className="flex items-center gap-2 rounded-full bg-superficie px-4 py-2 text-[13px] sombra hover:brightness-95">
                <ChevronDown size={15} className="text-suave" /> {rotuloAtual}
              </button>
            }
            itens={OPCOES[aba].map((o) => ({ rotulo: o.rotulo, onClick: () => escolherTipo(o.id) }))}
          />
          <div className="relative">
            <BotaoRedondo titulo="Filtrar por contas e categorias" onClick={() => setFiltrando(true)} cor={qtdFiltro ? ROXO : undefined}>
              <Filter size={17} />
            </BotaoRedondo>
            {qtdFiltro > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-roxo px-1 text-[10.5px] font-bold text-white">
                {qtdFiltro}
              </span>
            )}
          </div>
        </div>
      </div>

      <Card className="p-6">
        <div className="mb-6">{seletor}</div>
        {aba === "pizza" && <RelatorioPizza estado={estado} mes={mes} tipo={tipoPizza} titulo={rotuloAtual} filtroContas={filtro.contas} />}
        {aba === "linha" && <RelatorioLinha estado={estado} mes={mes} tipo={tipoLinha} titulo={rotuloAtual} />}
        {aba === "barras" && <RelatorioBarras estado={estado} mes={mes} tipo={tipoBarras} titulo={rotuloAtual} />}
      </Card>

      {filtrando && (
        <ModalFiltroRelatorio
          estado={estadoBruto}
          filtro={filtro}
          onFechar={() => setFiltrando(false)}
          onAplicar={(f) => {
            setFiltro(f);
            setFiltrando(false);
          }}
        />
      )}
    </div>
  );
}

type Estado = ReturnType<typeof useEstado>;

function Layout({ grafico, titulo, lista }: { grafico: React.ReactNode; titulo: string; lista: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-h-[320px] min-w-0">{grafico}</div>
      <div>
        <h3 className="mb-3 text-[16px] font-bold">{titulo}</h3>
        <div className="max-h-[440px] overflow-y-auto pr-2">{lista}</div>
      </div>
    </div>
  );
}

function SemDados() {
  return <div className="flex h-[320px] items-center justify-center text-[13px] text-suave">Nenhum dado neste período.</div>;
}

// ---------- Pizza ----------

function RelatorioPizza({ estado, mes, tipo, titulo, filtroContas }: { estado: Estado; mes: string; tipo: TipoPizza; titulo: string; filtroContas: string[] }) {
  const lista = useMemo(() => fatias(estado, mes, tipo, filtroContas), [estado, mes, tipo, filtroContas]);
  const positivas = lista.filter((f) => f.valor > 0);
  const total = lista.reduce((s, f) => s + f.valor, 0);
  const base = positivas.reduce((s, f) => s + f.valor, 0);
  const receita = tipo === "recCat" || tipo === "recConta";

  return (
    <Layout
      titulo={titulo}
      grafico={
        positivas.length === 0 ? (
          <SemDados />
        ) : (
          <div className="relative h-[340px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={positivas} dataKey="valor" nameKey="nome" innerRadius="68%" outerRadius="92%" paddingAngle={0} stroke="none" isAnimationActive={false}>
                  {positivas.map((f) => <Cell key={f.id} fill={f.cor} />)}
                </Pie>
                <Tooltip formatter={tooltipValor} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[18px]">{reais(total)}</span>
              <span className="text-[12px]">Total</span>
            </div>
          </div>
        )
      }
      lista={
        lista.length === 0 ? (
          <p className="text-[13px] text-suave">Nada por aqui.</p>
        ) : (
          lista.map((f) => (
            <div key={f.id} className="flex items-center gap-4 py-2.5">
              <BolaIcone icone={f.icone} cor={f.cor} size={30} />
              <div className="min-w-0 flex-1 text-[13px]">
                <div className="flex justify-between gap-3">
                  <span className="truncate text-roxo">{f.nome}</span>
                  <span style={{ color: tipo === "saldos" ? (f.valor >= 0 ? VERDE : VERMELHO) : receita ? VERDE : VERMELHO }}>{reais(f.valor)}</span>
                </div>
                <div className="flex justify-between text-[12px] text-suave">
                  <span>Porcentagem</span>
                  <span>{f.valor > 0 ? porcentagem(f.valor, base) : "—"}</span>
                </div>
              </div>
            </div>
          ))
        )
      }
    />
  );
}

// ---------- Linha ----------

function RelatorioLinha({ estado, mes, tipo, titulo }: { estado: Estado; mes: string; tipo: TipoLinha; titulo: string }) {
  const nome = nomeMes(mes);
  const ano = partes(mes + "-01").ano;
  const dados = useMemo(() => {
    if (tipo === "mes")
      return despesasDoMesPorDia(estado, mes).map((d) => ({
        rotulo: String(d.dia).padStart(2, "0"),
        longo: `${String(d.dia).padStart(2, "0")} ${nome}`,
        valor: d.valor,
      }));
    if (tipo === "semana")
      return despesasDoMesPorSemana(estado, mes).map((s) => {
        const r = `${String(s.inicio).padStart(2, "0")}–${String(s.fim).padStart(2, "0")}`;
        return { rotulo: r, longo: `${r} ${nome}`, valor: s.valor };
      });
    return despesasPorAno(estado, ano).map((m) => ({
      rotulo: MESES_CURTOS[partes(m.mes + "-01").mes - 1],
      longo: `${nomeMes(m.mes)} ${ano}`,
      valor: m.valor,
    }));
  }, [estado, mes, tipo, nome, ano]);
  const total = dados.reduce((s, d) => s + d.valor, 0);

  return (
    <Layout
      titulo={titulo}
      grafico={
        <div className="h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dados} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--linha)" />
              <XAxis dataKey="rotulo" tick={{ fontSize: 10 }} interval="preserveStartEnd" minTickGap={2} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={eixo} tick={{ fontSize: 10 }} width={64} tickLine={false} axisLine={false} domain={DOMINIO} />
              <Tooltip formatter={tooltipValor} labelFormatter={(_, p) => p?.[0]?.payload?.longo ?? ""} />
              <Line type="monotone" dataKey="valor" name="Despesas" stroke={VERMELHO} strokeWidth={2} dot={{ r: 3, fill: VERMELHO }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      }
      lista={
        <>
          {dados.map((d) => (
            <div key={d.longo} className="flex justify-between border-b border-linha py-1.5 text-[13px]">
              <span className="text-suave">{d.longo}</span>
              <span>{reais(d.valor)}</span>
            </div>
          ))}
          <div className="flex justify-between pt-3 text-[14px] font-bold">
            <span>Total</span>
            <span className="text-despesa">{reais(total)}</span>
          </div>
        </>
      }
    />
  );
}

// ---------- Barras ----------

function RelatorioBarras({ estado, mes, tipo, titulo }: { estado: Estado; mes: string; tipo: TipoBarras; titulo: string }) {
  const ano = partes(mes + "-01").ano;

  if (tipo === "diaSemana") return <BarrasDiaSemana estado={estado} mes={mes} titulo={titulo} />;

  const fluxo = tipo === "fluxo";
  const ini = inicioSemestre(mes);
  const dados = fluxo
    ? fluxoDeCaixaAnual(estado, ano).map((m) => ({ ...m, rotulo: MESES_CURTOS[partes(m.mes + "-01").mes - 1] }))
    : balancoMeses(estado, somarMeses(ini, 5), 6).map((m) => ({ ...m, acumulado: 0, rotulo: MESES_CURTOS[partes(m.mes + "-01").mes - 1] }));

  return (
    <Layout
      titulo={titulo}
      grafico={
        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dados} margin={{ top: 10, right: 10, left: 10, bottom: 0 }} barGap={6}>
              <CartesianGrid vertical={false} stroke="var(--linha)" />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={eixo} tick={{ fontSize: 10 }} width={64} tickLine={false} axisLine={false} domain={DOMINIO} />
              <Tooltip formatter={tooltipValor} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="receitas" name="Receita" fill={VERDE} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar dataKey="despesas" name="Despesa" fill={VERMELHO} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              {fluxo && <Line type="monotone" dataKey="acumulado" name="Saldo acumulado" stroke={ROXO} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      }
      lista={dados.map((d) => (
        <div key={d.mes} className="border-b border-linha py-2.5 text-[13px]">
          <div className="mb-1 font-medium text-roxo">
            {nomeMes(d.mes)} {partes(d.mes + "-01").ano}
          </div>
          <div className="flex justify-between text-suave">
            <span>Receita</span>
            <span className="text-texto">{reais(d.receitas)}</span>
          </div>
          <div className="flex justify-between text-suave">
            <span>Despesa</span>
            <span className="text-texto">{reais(d.despesas)}</span>
          </div>
          {fluxo && (
            <div className="flex justify-between text-suave">
              <span>Saldo acumulado</span>
              <span style={{ color: d.acumulado >= 0 ? VERDE : VERMELHO }}>{reais(d.acumulado)}</span>
            </div>
          )}
        </div>
      ))}
    />
  );
}

function BarrasDiaSemana({ estado, mes, titulo }: { estado: Estado; mes: string; titulo: string }) {
  const dados = useMemo(
    () => despesasPorDiaDaSemana(estado, mes).map((d) => ({ ...d, rotulo: DIAS_SEMANA[d.dia] })),
    [estado, mes],
  );
  return (
    <Layout
      titulo={titulo}
      grafico={
        <div className="h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--linha)" />
              <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={eixo} tick={{ fontSize: 10 }} width={64} tickLine={false} axisLine={false} domain={DOMINIO} />
              <Tooltip formatter={tooltipValor} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="total" name="Total" fill={VERMELHO} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              <Bar dataKey="media" name="Média por dia" fill="#FF8A80" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      }
      lista={dados.map((d) => (
        <div key={d.dia} className="border-b border-linha py-2.5 text-[13px]">
          <div className="mb-1 font-medium text-roxo">{DIAS_SEMANA_LONGOS[d.dia]}</div>
          <div className="flex justify-between text-suave">
            <span>Total ({d.ocorrencias} dias)</span>
            <span className="text-texto">{reais(d.total)}</span>
          </div>
          <div className="flex justify-between text-suave">
            <span>Média por dia</span>
            <span className="text-texto">{reais(d.media)}</span>
          </div>
        </div>
      ))}
    />
  );
}
