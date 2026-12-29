"use client";
// Cards configuráveis do Dashboard (Configurações → Dashboard escolhe quais aparecem).
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { AlertCircle, Check, CreditCard, Plus, Target } from "lucide-react";
import type { CardDashboard, Estado } from "@/lib/tipos";
import {
  balancoMeses, datasFatura, limiteDisponivel, limiteUsado, porCategoria, resumoMes, saldoConta,
  statusFatura, totalFatura, valorObjetivo,
} from "@/lib/calculos";
import { orcamentoDoMes } from "@/lib/limites";
import { DIAS_SEMANA, MESES_CURTOS, dataBR, dataExtenso, diaDaSemana, hoje, nomeMes, partes, reais, ultimoDiaDoMes } from "@/lib/formato";
import { useLoja } from "@/lib/store";
import { CORES_TIPO, useUI } from "@/lib/ui-estado";
import { BolaIcone } from "@/lib/icones";
import { Botao, Card, cx } from "@/components/ui";
import { despesasPorDia, favoritas, modeloDe, movimentoPorDia, pendentesDoMes } from "./calc";

const ROXO = "#6515DD";
const AZUL = "#2962FF";

export const TITULOS: Record<CardDashboard, string> = {
  despesasCategoria: "Despesas por categoria",
  frequenciaGastos: "Frequência de gastos",
  balancoMensal: "Balanço mensal",
  pendentes: "Transações pendentes",
  orcamento: "Planejamento mensal",
  favoritas: "Transações favoritas",
  calendario: "Calendário",
  contas: "Minhas contas",
  receitasCategoria: "Receitas por categoria",
  balancoSemestral: "Balanço semestral",
  balancoTrimestral: "Balanço trimestral",
  cartoes: "Cartões de crédito",
  objetivos: "Objetivos",
  economia: "Economia do mês",
  perfil: "Perfil",
};

const DESTINO: Record<CardDashboard, string> = {
  despesasCategoria: "/relatorios",
  frequenciaGastos: "/relatorios",
  balancoMensal: "/relatorios",
  pendentes: "/transacoes",
  orcamento: "/orcamentos",
  favoritas: "/transacoes",
  calendario: "/calendario",
  contas: "/contas",
  receitasCategoria: "/relatorios",
  balancoSemestral: "/relatorios",
  balancoTrimestral: "/relatorios",
  cartoes: "/cartoes",
  objetivos: "/objetivos",
  economia: "/desempenho",
  perfil: "/configuracoes",
};

/** Título cinza + card branco + rodapé "VER MAIS". */
export function BlocoDashboard({ tipo, estado, mes }: { tipo: CardDashboard; estado: Estado; mes: string }) {
  return (
    <section>
      <h2 className="mb-2 ml-1 text-[15px] font-medium text-suave">{TITULOS[tipo]}</h2>
      <Card className="flex flex-col overflow-hidden">
        <div className="min-h-[220px] flex-1 px-6 py-5">
          <Corpo tipo={tipo} estado={estado} mes={mes} />
        </div>
        <Link
          href={DESTINO[tipo]}
          className="border-t border-linha py-3.5 text-center text-[12px] font-medium uppercase tracking-wide text-roxo hover:bg-black/[0.03]"
        >
          Ver mais
        </Link>
      </Card>
    </section>
  );
}

function Corpo({ tipo, estado, mes }: { tipo: CardDashboard; estado: Estado; mes: string }) {
  switch (tipo) {
    case "despesasCategoria":
      return <Rosca estado={estado} mes={mes} tipo="despesa" />;
    case "receitasCategoria":
      return <Rosca estado={estado} mes={mes} tipo="receita" />;
    case "frequenciaGastos":
      return <Frequencia estado={estado} mes={mes} />;
    case "balancoMensal":
      return <BalancoMensal estado={estado} mes={mes} />;
    case "balancoSemestral":
      return <BalancoBarras estado={estado} mes={mes} n={6} />;
    case "balancoTrimestral":
      return <BalancoBarras estado={estado} mes={mes} n={3} />;
    case "pendentes":
      return <Pendentes estado={estado} mes={mes} />;
    case "orcamento":
      return <Orcamento estado={estado} mes={mes} />;
    case "favoritas":
      return <Favoritas estado={estado} />;
    case "calendario":
      return <Calendario estado={estado} mes={mes} />;
    case "contas":
      return <Contas estado={estado} mes={mes} />;
    case "cartoes":
      return <Cartoes estado={estado} mes={mes} />;
    case "objetivos":
      return <Objetivos estado={estado} />;
    case "economia":
      return <Economia estado={estado} mes={mes} />;
    case "perfil":
      return <Perfil estado={estado} />;
  }
}

// ---------- peças ----------

function SemDados({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-center text-[13px] text-suave">
      <svg width="64" height="52" viewBox="0 0 64 52" fill="none" aria-hidden>
        <rect x="6" y="26" width="10" height="22" rx="2" fill={ROXO} opacity=".25" />
        <rect x="22" y="16" width="10" height="32" rx="2" fill={ROXO} opacity=".45" />
        <rect x="38" y="30" width="10" height="18" rx="2" fill={ROXO} opacity=".25" />
        <circle cx="52" cy="10" r="6" fill="#F6C344" />
      </svg>
      <p className="max-w-[260px]">{children}</p>
    </div>
  );
}

function dinheiroCurto(centavos: number) {
  const v = centavos / 100;
  if (Math.abs(v) >= 1000) return `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
}

const dicaValor = (v: unknown) => reais(Number(v));

// ---------- rosca por categoria ----------

function Rosca({ estado, mes, tipo }: { estado: Estado; mes: string; tipo: "despesa" | "receita" }) {
  const fatias = porCategoria(estado, mes, tipo);
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  if (!total) {
    return <SemDados>{tipo === "despesa" ? "Nenhuma despesa" : "Nenhuma receita"} em {nomeMes(mes, false)} ainda.</SemDados>;
  }
  return (
    <div className="relative h-[200px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={fatias} dataKey="valor" nameKey="nome" innerRadius="76%" outerRadius="100%" stroke="none" isAnimationActive={false}>
            {fatias.map((f) => (
              <Cell key={f.categoriaId} fill={f.cor} />
            ))}
          </Pie>
          <Tooltip formatter={dicaValor} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[15px]">{reais(total)}</span>
        <span className="text-[11px]">Total</span>
      </div>
    </div>
  );
}

// ---------- frequência de gastos ----------

function Frequencia({ estado, mes }: { estado: Estado; mes: string }) {
  const dias = despesasPorDia(estado, mes);
  if (!dias.some((d) => d.valor)) return <SemDados>Nenhum gasto em {nomeMes(mes, false)} ainda.</SemDados>;
  return (
    <div className="h-[200px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={dias} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--linha)" />
          <XAxis dataKey="dia" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} interval={4} />
          <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={dinheiroCurto} width={52} />
          <Tooltip formatter={dicaValor} labelFormatter={(d) => `Dia ${d}`} />
          <Line type="monotone" dataKey="valor" name="Despesas" stroke={CORES_TIPO.despesa} strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------- balanços ----------

function BalancoMensal({ estado, mes }: { estado: Estado; mes: string }) {
  const r = resumoMes(estado, mes);
  const linhas = [
    { nome: "Receitas", valor: r.receitas, cor: CORES_TIPO.receita },
    { nome: "Despesas", valor: r.despesas, cor: CORES_TIPO.despesa },
    { nome: "Balanço", valor: r.balanco, cor: AZUL },
  ];
  const maior = Math.max(r.receitas, r.despesas, 1);
  return (
    <div className="flex flex-col gap-5 pt-2">
      {linhas.map((l) => (
        <div key={l.nome}>
          <div className="flex items-baseline justify-between text-[14px]">
            <span>{l.nome}</span>
            <span className="font-medium" style={{ color: l.cor }}>{reais(l.valor)}</span>
          </div>
          {l.nome !== "Balanço" && (
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-linha">
              <div className="h-full rounded-full" style={{ width: `${(l.valor / maior) * 100}%`, background: l.cor }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function BalancoBarras({ estado, mes, n }: { estado: Estado; mes: string; n: number }) {
  const dados = balancoMeses(estado, mes, n).map((b) => ({
    ...b,
    rotulo: MESES_CURTOS[partes(b.mes + "-01").mes - 1],
  }));
  if (!dados.some((d) => d.receitas || d.despesas)) return <SemDados>Sem movimentação nos últimos {n} meses.</SemDados>;
  return (
    <div className="h-[210px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="var(--linha)" />
          <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={dinheiroCurto} width={52} />
          <Tooltip formatter={dicaValor} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
          <Bar dataKey="receitas" name="Receitas" fill={CORES_TIPO.receita} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="despesas" name="Despesas" fill={CORES_TIPO.despesa} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------- pendentes ----------

function Pendentes({ estado, mes }: { estado: Estado; mes: string }) {
  const efetivar = useLoja((s) => s.efetivar);
  const lista = pendentesDoMes(estado, mes);
  if (!lista.length) return <SemDados>Nenhuma transação pendente em {nomeMes(mes, false)}. Tudo em dia!</SemDados>;
  return (
    <ul className="-mx-2 max-h-[260px] overflow-y-auto">
      {lista.map((t) => {
        const cat = estado.categorias.find((c) => c.id === t.categoriaId);
        const atrasada = t.data < hoje();
        return (
          <li key={t.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-black/[0.03]">
            <BolaIcone icone={cat?.icone ?? "outros"} cor={cat?.cor ?? "#9E9E9E"} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px]">{t.descricao || cat?.nome || "Sem descrição"}</div>
              <div className={cx("flex items-center gap-1 text-[12px]", atrasada ? "text-despesa" : "text-suave")}>
                {atrasada && <AlertCircle size={12} />} {dataBR(t.data)}
              </div>
            </div>
            <span className="text-[14px] font-medium" style={{ color: CORES_TIPO[t.tipo] }}>{reais(t.valor)}</span>
            <button
              title={t.tipo === "receita" ? "Marcar como recebida" : "Marcar como paga"}
              aria-label="Efetivar"
              onClick={() => efetivar(t.id, true)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-linha text-suave transition hover:border-receita hover:bg-receita hover:text-white"
            >
              <Check size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- planejamento ----------

function Orcamento({ estado, mes }: { estado: Estado; mes: string }) {
  const router = useRouter();
  const itens = orcamentoDoMes(estado, mes);
  if (!itens.length) {
    return (
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 text-center">
        <svg width="84" height="64" viewBox="0 0 84 64" fill="none" aria-hidden>
          <rect x="10" y="8" width="50" height="50" rx="6" fill="#efe6fd" />
          <path d="M20 24h30M20 34h22M20 44h26" stroke={ROXO} strokeWidth="3" strokeLinecap="round" opacity=".6" />
          <circle cx="64" cy="46" r="12" fill="#F6C344" />
          <path d="M59 46l4 4 7-8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="mt-2 text-[14px]">Opa! Você ainda não possui um planejamento definido para este mês.</p>
        <p className="text-[13px] text-suave">Melhore seu controle financeiro agora!</p>
        <Botao className="mt-3" onClick={() => router.push("/orcamentos")}>Definir meu planejamento</Botao>
      </div>
    );
  }
  const totalLimite = itens.reduce((s, i) => s + i.valor, 0);
  const totalGasto = itens.reduce((s, i) => s + i.gasto, 0);
  return (
    <div>
      <div className="mb-4 flex justify-between text-[13px]">
        <span className="text-suave">Gasto {reais(totalGasto)}</span>
        <span className="text-suave">Planejado {reais(totalLimite)}</span>
      </div>
      <ul className="flex max-h-[260px] flex-col gap-4 overflow-y-auto pr-1">
        {itens.map((i) => {
          const p = i.valor ? Math.min(100, (i.gasto / i.valor) * 100) : 100;
          const estourou = i.gasto > i.valor;
          return (
            <li key={i.id} className="flex items-center gap-3">
              <BolaIcone icone={i.icone} cor={i.cor} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-[13px]">
                  <span className="truncate">{i.nome}</span>
                  <span className={cx("shrink-0", estourou && "text-despesa")}>
                    {reais(i.gasto)} <span className="text-suave">/ {reais(i.valor)}</span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-linha">
                  <div className="h-full rounded-full" style={{ width: `${p}%`, background: estourou ? CORES_TIPO.despesa : i.cor }} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------- favoritas ----------

function Favoritas({ estado }: { estado: Estado }) {
  const abrirForm = useUI((s) => s.abrirForm);
  const lista = favoritas(estado);
  if (!lista.length) {
    return <SemDados>Marque uma transação como favorita (♡ ao lado da descrição) pra lançar de novo com um clique.</SemDados>;
  }
  return (
    <ul className="-mx-2">
      {lista.map((t) => {
        const cat = estado.categorias.find((c) => c.id === t.categoriaId);
        return (
          <li key={t.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-black/[0.03]">
            <BolaIcone icone={cat?.icone ?? (t.tipo === "transferencia" ? "banco" : "outros")} cor={cat?.cor ?? CORES_TIPO[t.tipo]} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px]">{t.descricao || cat?.nome || "Sem descrição"}</div>
              <div className="truncate text-[12px] text-suave">{cat?.nome ?? "Transferência"}</div>
            </div>
            <span className="text-[14px] font-medium" style={{ color: CORES_TIPO[t.tipo] }}>{reais(t.valor)}</span>
            <button
              title="Lançar de novo"
              aria-label="Lançar de novo"
              onClick={() => abrirForm({ tipo: t.tipo, padrao: modeloDe(t) })}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white transition hover:brightness-110"
              style={{ background: CORES_TIPO[t.tipo] }}
            >
              <Plus size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- calendário ----------

function Calendario({ estado, mes }: { estado: Estado; mes: string }) {
  const mov = movimentoPorDia(estado, mes);
  const ultimo = partes(ultimoDiaDoMes(mes)).dia;
  const inicio = diaDaSemana(mes + "-01");
  const hj = hoje();
  const celulas: (number | null)[] = [...Array(inicio).fill(null), ...Array.from({ length: ultimo }, (_, i) => i + 1)];
  return (
    <div>
      <div className="grid grid-cols-7 text-center text-[11px] uppercase text-suave">
        {DIAS_SEMANA.map((d) => (
          <span key={d} className="py-1">{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[13px]">
        {celulas.map((dia, i) => {
          if (!dia) return <span key={`v${i}`} />;
          const m = mov.get(dia);
          const ehHoje = `${mes}-${String(dia).padStart(2, "0")}` === hj;
          return (
            <div key={dia} className="flex flex-col items-center py-0.5">
              <span className={cx("flex h-7 w-7 items-center justify-center rounded-full", ehHoje && "bg-roxo font-bold text-white")}>{dia}</span>
              <span className="flex h-1.5 gap-0.5">
                {m?.receita && <i className="h-1.5 w-1.5 rounded-full bg-receita" />}
                {m?.despesa && <i className="h-1.5 w-1.5 rounded-full bg-despesa" />}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex justify-center gap-4 text-[11px] text-suave">
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-receita" /> Receitas</span>
        <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-despesa" /> Despesas</span>
      </div>
    </div>
  );
}

// ---------- contas ----------

function Contas({ estado, mes }: { estado: Estado; mes: string }) {
  const contas = estado.contas.filter((c) => !c.arquivada);
  if (!contas.length) return <SemDados>Nenhuma conta cadastrada ainda.</SemDados>;
  const fim = ultimoDiaDoMes(mes);
  const hj = hoje();
  const linhas = contas.map((c) => ({ c, atual: saldoConta(estado, c.id, hj, false), previsto: saldoConta(estado, c.id, fim, true) }));
  const soma = linhas.filter((l) => l.c.incluirNaSoma);
  return (
    <div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-5 border-b border-linha pb-2 text-[12px] text-suave">
        <span>Conta</span>
        <span className="text-right">Saldo atual</span>
        <span className="text-right">Previsto</span>
      </div>
      <ul>
        {linhas.map(({ c, atual, previsto }) => (
          <li key={c.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-5 py-2.5 text-[13.5px]">
            <span className="flex min-w-0 items-center gap-3">
              <BolaIcone icone="banco" cor={c.cor} size={30} />
              <span className="truncate">{c.nome}</span>
            </span>
            <span className={cx("text-right", atual < 0 && "text-despesa")}>{reais(atual)}</span>
            <span className={cx("text-right text-suave", previsto < 0 && "text-despesa")}>{reais(previsto)}</span>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-5 border-t border-linha pt-2.5 text-[13.5px] font-bold">
        <span>Total</span>
        <span className="text-right">{reais(soma.reduce((s, l) => s + l.atual, 0))}</span>
        <span className="text-right">{reais(soma.reduce((s, l) => s + l.previsto, 0))}</span>
      </div>
    </div>
  );
}

// ---------- cartões ----------

function Cartoes({ estado, mes }: { estado: Estado; mes: string }) {
  const [aba, setAba] = useState<"abertas" | "fechadas">("abertas");
  const cartoes = estado.cartoes.filter((c) => !c.arquivado);
  if (!cartoes.length) return <SemDados>Nenhum cartão de crédito cadastrado ainda.</SemDados>;
  const linhas = cartoes
    .map((c) => ({ c, status: statusFatura(estado, c, mes), valor: totalFatura(estado, c.id, mes), venc: datasFatura(c, mes).vencimento }))
    .filter((l) => (aba === "abertas" ? l.status === "aberta" || l.status === "vazia" : l.status === "fechada" || l.status === "paga"));
  const total = linhas.reduce((s, l) => s + l.valor, 0);
  return (
    <div>
      <div className="mb-4 flex rounded-full bg-cabecalho p-1 text-[12.5px]">
        {(["abertas", "fechadas"] as const).map((a) => (
          <button
            key={a}
            onClick={() => setAba(a)}
            className={cx("flex-1 rounded-full py-1.5 transition", aba === a ? "bg-cartao font-medium text-white" : "text-suave")}
          >
            Faturas {a}
          </button>
        ))}
      </div>
      {!linhas.length ? (
        <p className="py-8 text-center text-[13px] text-suave">Nenhuma fatura {aba === "abertas" ? "aberta" : "fechada"} em {nomeMes(mes, false)}.</p>
      ) : (
        <ul className="flex flex-col gap-5">
          {linhas.map(({ c, valor, venc, status }) => {
            const usado = limiteUsado(estado, c.id);
            const p = c.limite ? Math.min(100, (usado / c.limite) * 100) : 0;
            return (
              <li key={c.id}>
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white" style={{ background: c.cor || "#00796B" }}>
                    <CreditCard size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-medium">{c.nome}</div>
                    <div className="text-[12px] text-suave">
                      {status === "paga" ? "Fatura paga · " : ""}Vence em {dataExtenso(venc)}
                    </div>
                  </div>
                  <span className="text-[14px] font-bold" style={{ color: CORES_TIPO.cartao }}>{reais(valor)}</span>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-linha">
                  <div className="h-full rounded-full bg-cartao" style={{ width: `${p}%` }} />
                </div>
                <div className="mt-1 flex justify-between text-[11.5px] text-suave">
                  <span>{p.toFixed(0)}% do limite</span>
                  <span>Limite Disponível {reais(limiteDisponivel(estado, c))}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-5 flex justify-between border-t border-linha pt-3 text-[14px] font-bold">
        <span>TOTAL</span>
        <span style={{ color: CORES_TIPO.cartao }}>{reais(total)}</span>
      </div>
    </div>
  );
}

// ---------- objetivos ----------

function Objetivos({ estado }: { estado: Estado }) {
  const lista = estado.objetivos.filter((o) => !o.concluido);
  if (!lista.length) {
    return (
      <SemDados>
        Nenhum objetivo em andamento. <Link href="/objetivos" className="text-roxo">Criar novo objetivo</Link>
      </SemDados>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {lista.map((o) => {
        const guardado = valorObjetivo(o.movimentos);
        const p = o.valorAlvo ? Math.max(0, Math.min(100, (guardado / o.valorAlvo) * 100)) : 0;
        return (
          <li key={o.id} className="flex items-center gap-3">
            {o.icone ? <BolaIcone icone={o.icone} cor={o.cor} size={34} /> : <Target size={34} color={o.cor} />}
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2 text-[13.5px]">
                <span className="truncate font-medium">{o.nome}</span>
                <span className="shrink-0 text-suave">{p.toFixed(0)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-linha">
                <div className="h-full rounded-full" style={{ width: `${p}%`, background: o.cor }} />
              </div>
              <div className="mt-1 text-[11.5px] text-suave">
                {reais(guardado)} de {reais(o.valorAlvo)}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- economia ----------

function Economia({ estado, mes }: { estado: Estado; mes: string }) {
  const r = resumoMes(estado, mes);
  if (!r.receitas) return <SemDados>Sem receitas em {nomeMes(mes, false)} pra calcular a economia.</SemDados>;
  const p = (r.balanco / r.receitas) * 100;
  const positivo = p >= 0;
  const cor = positivo ? CORES_TIPO.receita : CORES_TIPO.despesa;
  const arco = Math.max(0, Math.min(100, p));
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-2">
      <div className="relative h-[130px] w-[130px]">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
          <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--linha)" strokeWidth="3" />
          <circle cx="18" cy="18" r="15.9" fill="none" stroke={cor} strokeWidth="3" strokeDasharray={`${arco} 100`} strokeLinecap="round" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-titulo text-[24px] font-bold" style={{ color: cor }}>
          {p.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%
        </span>
      </div>
      <p className="text-center text-[13.5px]">
        {positivo ? (
          <>Você economizou <b style={{ color: cor }}>{reais(r.balanco)}</b> das suas receitas em {nomeMes(mes, false)}.</>
        ) : (
          <>Você gastou <b style={{ color: cor }}>{reais(-r.balanco)}</b> a mais do que recebeu em {nomeMes(mes, false)}.</>
        )}
      </p>
    </div>
  );
}

// ---------- perfil ----------

function Perfil({ estado }: { estado: Estado }) {
  const nome = estado.preferencias.nomeUsuario || "Você";
  const iniciais = nome.split(/\s+/).filter((p) => p.length > 1 || /[A-ZÀ-Ú]/.test(p)).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
  const itens = [
    { rotulo: "Contas", n: estado.contas.filter((c) => !c.arquivada).length },
    { rotulo: "Cartões", n: estado.cartoes.filter((c) => !c.arquivado).length },
    { rotulo: "Transações", n: estado.transacoes.length },
  ];
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-roxo font-titulo text-[22px] font-bold text-white">{iniciais || "GL"}</span>
      <div className="font-titulo text-[18px] font-bold">{nome}</div>
      <div className="grid w-full grid-cols-3 divide-x divide-linha text-center">
        {itens.map((i) => (
          <div key={i.rotulo}>
            <div className="font-titulo text-[20px] font-bold text-roxo">{i.n.toLocaleString("pt-BR")}</div>
            <div className="text-[12px] text-suave">{i.rotulo}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
