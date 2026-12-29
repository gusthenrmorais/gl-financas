"use client";
// Moldura do app: barra lateral de ícones, botão "+", topo com mês e usuário.
import { registrarSW } from "@/lib/notificacoes";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight, BarChart3, CalendarDays, ChevronDown, ChevronRight, CloudDownload, CloudUpload, CreditCard,
  Flag, HelpCircle, Home, Landmark, List, MoreHorizontal, PieChart, Plus, Settings, Tag, Target, TrendingDown,
  TrendingUp, Bookmark, LogOut, Cloud, CloudOff,
  MessageCircle, Sparkles,
  Bell,
} from "lucide-react";
import { useLoja } from "@/lib/store";
import { useUI } from "@/lib/ui-estado";
import { nomeMes } from "@/lib/formato";
import { FormTransacaoHost } from "./FormTransacao";
import { VerAnexoHost } from "./Anexos";
import { Avisos, cx, SeletorMes, useFora } from "./ui";
import { exportarCSV } from "@/lib/importar";
import { iniciarSync, sair, supabase, syncLigado, useSync } from "@/lib/sync";

const NAV = [
  { href: "/dashboard", icone: Home, nome: "Dashboard" },
  { href: "/contas", icone: Landmark, nome: "Contas" },
  { href: "/transacoes", icone: List, nome: "Transações" },
  { href: "/cartoes", icone: CreditCard, nome: "Cartões de crédito", cor: "#00796B" },
  { href: "/consultor", icone: Sparkles, nome: "Consultor: posso comprar?" },
  { href: "/banco", icone: MessageCircle, nome: "Banco e WhatsApp" },
  { href: "/orcamentos", icone: Flag, nome: "Planejamento" },
  { href: "/relatorios", icone: PieChart, nome: "Relatórios" },
];

const MAIS = [
  { href: "/objetivos", icone: Target, nome: "Objetivos" },
  { href: "/categorias", icone: Bookmark, nome: "Categorias" },
  { href: "/tags", icone: Tag, nome: "Tags" },
  { href: "/vencimentos", icone: Bell, nome: "Contas a vencer" },
  { href: "/calendario", icone: CalendarDays, nome: "Calendário" },
  { href: "/desempenho", icone: BarChart3, nome: "Meu Desempenho" },
  { href: "/importar", icone: CloudDownload, nome: "Importar transações" },
];

/** Cor de destaque da tela (o "+" e o item ativo mudam de cor como no original). */
function corDaRota(p: string): string {
  if (p.startsWith("/cartoes") || p.startsWith("/fatura")) return "#00796B";
  return "#6515DD";
}

export function Shell({ children }: { children: ReactNode }) {
  const [pronto, setPronto] = useState(false);
  const [semAcesso, setSemAcesso] = useState(false);
  const tema = useLoja((s) => s.preferencias.tema);
  const router = useRouter();

  useEffect(() => {
    (async () => {
      await useLoja.persist.rehydrate();
      if (syncLigado()) {
        const { data } = await supabase().auth.getSession();
        if (!data.session) return router.replace("/entrar");
        if (!(await iniciarSync())) return setSemAcesso(true);
      }
      useLoja.getState().estenderFixas();
      setPronto(true);
      registrarSW();
    })();
  }, [router]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", tema === "escuro");
  }, [tema]);

  if (semAcesso) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 text-center">
        <Logo tamanho={56} />
        <p className="text-[14px]">Seu login ainda não foi ligado aos dados da casa.</p>
        <button onClick={sair} className="text-[13px] font-bold text-roxo">Sair</button>
      </div>
    );
  }
  if (!pronto) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Logo tamanho={56} />
      </div>
    );
  }
  return <Moldura>{children}</Moldura>;
}

export function Logo({ tamanho = 36 }: { tamanho?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-[10px] bg-roxo font-titulo font-black text-white"
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}
    >
      GL
    </span>
  );
}

function Moldura({ children }: { children: ReactNode }) {
  const p = usePathname();
  const cor = corDaRota(p);
  const [expandida, setExpandida] = useState(false);
  return (
    <div className="flex min-h-screen">
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-30 hidden flex-col bg-superficie py-4 transition-all md:flex",
          expandida ? "w-[220px]" : "w-[68px]",
        )}
      >
        <Link href="/dashboard" className="mb-5 flex items-center gap-3 px-4">
          <Logo />
          {expandida && <span className="font-titulo text-[18px] font-bold text-roxo">GL Finanças</span>}
        </Link>
        <button
          onClick={() => setExpandida(!expandida)}
          className="absolute -right-3 top-[86px] flex h-6 w-6 items-center justify-center rounded-full bg-superficie text-suave sombra"
          aria-label="Expandir menu"
        >
          <ChevronRight size={14} className={expandida ? "rotate-180" : ""} />
        </button>
        <div className="mb-5 px-3.5">
          <BotaoNovo cor={cor} expandida={expandida} />
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <ItemNav key={n.href} {...n} ativo={p.startsWith(n.href) || (n.href === "/cartoes" && p.startsWith("/fatura"))} cor={n.cor ?? "#6515DD"} expandida={expandida} />
          ))}
          <MenuMais ativo={MAIS.some((m) => p.startsWith(m.href))} expandida={expandida} />
          <ItemNav href="/configuracoes" icone={Settings} nome="Configurações" ativo={p.startsWith("/configuracoes")} cor="#6515DD" expandida={expandida} />
        </nav>
        <div className="mt-auto flex flex-col items-start gap-1 px-5 text-suave">
          <Link href="/ajuda" title="Ajuda"><HelpCircle size={20} /></Link>
          <span className="text-[9px]">gl-1.0</span>
        </div>
      </aside>
      <div className={cx("min-w-0 flex-1 transition-all", expandida ? "md:ml-[220px]" : "md:ml-[68px]")}>
        <Topo />
        <main className="px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-2 md:px-6 md:pb-16 lg:px-[70px]">{children}</main>
      </div>
      <BarraCelular cor={cor} />
      <FormTransacaoHost />
      <VerAnexoHost />
      <Avisos />
    </div>
  );
}

function ItemNav({ href, icone: I, nome, ativo, cor, expandida }: { href: string; icone: typeof Home; nome: string; ativo: boolean; cor: string; expandida: boolean }) {
  return (
    <Link
      href={href}
      title={nome}
      className="relative flex h-11 items-center gap-4 px-6 text-[#5f5f5f] hover:bg-black/5"
      style={ativo ? { color: cor } : undefined}
    >
      {ativo && <span className="absolute left-0 top-1 h-9 w-[3px] rounded-r" style={{ background: cor }} />}
      <I size={19} strokeWidth={1.7} />
      {expandida && <span className="text-[13.5px]">{nome}</span>}
    </Link>
  );
}

function MenuMais({ ativo, expandida }: { ativo: boolean; expandida: boolean }) {
  const [aberto, setAberto] = useState(false);
  const ref = useFora<HTMLDivElement>(() => setAberto(false));
  const estado = useLoja;
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setAberto(!aberto)}
        title="Mais"
        className="relative flex h-11 w-full items-center gap-4 px-6 text-[#5f5f5f] hover:bg-black/5"
        style={ativo ? { color: "#6515DD" } : undefined}
      >
        {ativo && <span className="absolute left-0 top-1 h-9 w-[3px] rounded-r bg-roxo" />}
        <MoreHorizontal size={19} />
        {expandida && <span className="text-[13.5px]">Mais</span>}
      </button>
      {aberto && (
        <div className="absolute left-[40px] top-0 z-40 w-[210px] rounded-2xl bg-superficie py-2 sombra-2">
          {MAIS.map((m) => (
            <Link key={m.href} href={m.href} onClick={() => setAberto(false)} className="flex items-center gap-4 px-4 py-2.5 text-[13.5px] hover:bg-black/5">
              <m.icone size={17} className="text-suave" /> {m.nome}
            </Link>
          ))}
          <button
            onClick={() => {
              setAberto(false);
              exportarCSV(estado.getState());
            }}
            className="flex w-full items-center gap-4 px-4 py-2.5 text-left text-[13.5px] hover:bg-black/5"
          >
            <CloudUpload size={17} className="text-suave" /> Exportar transações
          </button>
          {syncLigado() && (
            <button onClick={sair} className="flex w-full items-center gap-4 px-4 py-2.5 text-left text-[13.5px] hover:bg-black/5">
              <LogOut size={17} className="text-suave" /> Sair
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function BotaoNovo({ cor, expandida }: { cor: string; expandida: boolean }) {
  const [aberto, setAberto] = useState(false);
  const abrir = useUI((s) => s.abrirForm);
  const ref = useFora<HTMLDivElement>(() => setAberto(false));
  const itens = [
    { tipo: "despesa" as const, nome: "Despesa", icone: <TrendingDown size={15} color="#F44336" /> },
    { tipo: "receita" as const, nome: "Receita", icone: <TrendingUp size={15} color="#4CAF50" /> },
    { tipo: "cartao" as const, nome: "Despesa cartão", icone: <CreditCard size={15} color="#00796B" /> },
    { tipo: "transferencia" as const, nome: "Transferência", icone: <ArrowLeftRight size={15} color="#2962FF" /> },
  ];
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setAberto(!aberto)}
        aria-label="Novo lançamento"
        className={cx("flex h-[42px] items-center justify-center gap-2 rounded-full text-white sombra-2 hover:brightness-110", expandida ? "w-full" : "w-[42px]")}
        style={{ background: cor }}
      >
        <Plus size={20} />
        {expandida && <span className="text-[13px] font-bold">NOVO</span>}
      </button>
      {aberto && (
        <div className="absolute left-0 top-0 z-40 w-[200px] rounded-2xl bg-superficie py-2 sombra-2">
          {itens.map((i) => (
            <button
              key={i.tipo}
              onClick={() => {
                setAberto(false);
                abrir({ tipo: i.tipo });
              }}
              className="flex w-full items-center gap-4 px-4 py-2.5 text-left text-[13px] hover:bg-black/5"
            >
              {i.icone} {i.nome}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Telas onde o topo mostra o seletor de mês "dezembro ▾". */
const COM_MES = ["/dashboard", "/contas"];

function Topo() {
  const p = usePathname();
  const router = useRouter();
  const mes = useLoja((s) => s.mes);
  const setMes = useLoja((s) => s.setMes);
  const nome = useLoja((s) => s.preferencias.nomeUsuario);
  const [mesAberto, setMesAberto] = useState(false);
  return (
    <header className="flex h-[calc(60px+env(safe-area-inset-top))] items-center justify-between gap-2 px-4 pt-[env(safe-area-inset-top)] md:h-[76px] md:px-6 md:pt-0 lg:px-[70px]">
      <div className="hidden w-40 md:block" />
      <Link href="/dashboard" className="md:hidden"><Logo tamanho={32} /></Link>
      {COM_MES.some((r) => p.startsWith(r)) ? (
        <div className="relative">
          <button onClick={() => setMesAberto(!mesAberto)} className="flex items-center gap-3 rounded-full border border-[#c9c9c9] bg-superficie px-5 py-1.5 text-[13px]">
            {nomeMes(mes, false)} <ChevronDown size={15} />
          </button>
          {mesAberto && (
            <div className="absolute left-1/2 top-11 z-40 -translate-x-1/2 rounded-2xl bg-superficie p-3 sombra-2">
              <SeletorMes mes={mes} onChange={(m) => setMes(m)} />
              <button onClick={() => setMesAberto(false)} className="mt-2 w-full text-[12px] text-roxo">OK</button>
            </div>
          )}
        </div>
      ) : (
        <div />
      )}
      <button onClick={() => router.push("/configuracoes")} className="flex items-center justify-end gap-3 md:w-40">
        <IndicadorSync />
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#bdbdbd] text-[14px] text-white">
          {nome.trim()[0]?.toUpperCase() ?? "G"}
        </span>
        <span className="hidden truncate text-[13px] font-bold md:inline">{nome}</span>
        <ChevronDown size={14} className="hidden shrink-0 rounded-full border border-current md:block" />
      </button>
    </header>
  );
}

const TEXTO_SYNC = { local: "", carregando: "Carregando…", salvo: "Salvo na nuvem", salvando: "Salvando…", offline: "Sem internet: salvo neste aparelho", erro: "Não consegui salvar, tentando de novo" };

function IndicadorSync() {
  const status = useSync((s) => s.status);
  if (status === "local") return null;
  const ruim = status === "offline" || status === "erro";
  const I = ruim ? CloudOff : Cloud;
  return (
    <span title={TEXTO_SYNC[status]} className={cx("shrink-0", ruim ? "text-despesa" : "text-suave", status === "salvando" && "animate-pulse")}>
      <I size={16} />
    </span>
  );
}

/** Celular: barra de baixo com as telas principais, o "+" no meio e o "Mais" abrindo uma folha com o resto. */
function BarraCelular({ cor }: { cor: string }) {
  const p = usePathname();
  const abrir = useUI((s) => s.abrirForm);
  const [folha, setFolha] = useState<"" | "novo" | "mais">("");
  const fechar = () => setFolha("");
  const item = (href: string, I: typeof Home, nome: string, ativo = p.startsWith(href)) => (
    <Link href={href} onClick={fechar} className="flex flex-1 flex-col items-center gap-0.5 pt-2 text-[10.5px]" style={{ color: ativo ? cor : "#757575" }}>
      <I size={21} strokeWidth={1.8} />
      {nome}
    </Link>
  );
  const novos = [
    { tipo: "despesa" as const, nome: "Despesa", icone: <TrendingDown size={20} color="#F44336" /> },
    { tipo: "receita" as const, nome: "Receita", icone: <TrendingUp size={20} color="#4CAF50" /> },
    { tipo: "cartao" as const, nome: "Despesa cartão", icone: <CreditCard size={20} color="#00796B" /> },
    { tipo: "transferencia" as const, nome: "Transferência", icone: <ArrowLeftRight size={20} color="#2962FF" /> },
  ];
  const mais = [
    { href: "/vencimentos", icone: Bell, nome: "Contas a vencer" },
    { href: "/cartoes", icone: CreditCard, nome: "Cartões" },
    { href: "/banco", icone: MessageCircle, nome: "Banco e WhatsApp" },
    { href: "/contas", icone: Landmark, nome: "Contas" },
    { href: "/orcamentos", icone: Flag, nome: "Planejamento" },
    { href: "/relatorios", icone: PieChart, nome: "Relatórios" },
    ...MAIS,
    { href: "/configuracoes", icone: Settings, nome: "Configurações" },
    { href: "/ajuda", icone: HelpCircle, nome: "Ajuda" },
  ];
  return (
    <>
      {folha && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={fechar}>
          <div
            className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-[24px] bg-superficie px-2 pb-[calc(84px+env(safe-area-inset-bottom))] pt-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-black/15" />
            {folha === "novo"
              ? novos.map((n) => (
                  <button
                    key={n.tipo}
                    onClick={() => {
                      fechar();
                      abrir({ tipo: n.tipo });
                    }}
                    className="flex w-full items-center gap-4 rounded-xl px-4 py-3.5 text-left text-[15px] active:bg-black/5"
                  >
                    {n.icone} {n.nome}
                  </button>
                ))
              : (
                <div className="grid grid-cols-3 gap-1">
                  {mais.map((m) => (
                    <Link key={m.href} href={m.href} onClick={fechar} className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-center text-[12px] active:bg-black/5">
                      <m.icone size={22} className="text-roxo" /> {m.nome}
                    </Link>
                  ))}
                  <button onClick={() => { fechar(); exportarCSV(useLoja.getState()); }} className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-[12px] active:bg-black/5">
                    <CloudUpload size={22} className="text-roxo" /> Exportar
                  </button>
                  {syncLigado() && (
                    <button onClick={sair} className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-[12px] text-despesa active:bg-black/5">
                      <LogOut size={22} /> Sair
                    </button>
                  )}
                </div>
              )}
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(64px+env(safe-area-inset-bottom))] items-start bg-superficie pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(0,0,0,0.08)] md:hidden">
        {item("/dashboard", Home, "Início")}
        {item("/transacoes", List, "Transações")}
        <div className="flex flex-1 justify-center">
          <button
            onClick={() => setFolha(folha === "novo" ? "" : "novo")}
            aria-label="Novo lançamento"
            className="-mt-5 flex h-[54px] w-[54px] items-center justify-center rounded-full text-white sombra-2"
            style={{ background: cor }}
          >
            <Plus size={26} className={cx("transition-transform", folha === "novo" && "rotate-45")} />
          </button>
        </div>
        {item("/consultor", Sparkles, "Consultor")}
        <button onClick={() => setFolha(folha === "mais" ? "" : "mais")} className="flex flex-1 flex-col items-center gap-0.5 pt-2 text-[10.5px]" style={{ color: folha === "mais" ? cor : "#757575" }}>
          <MoreHorizontal size={21} />
          Mais
        </button>
      </nav>
    </>
  );
}
