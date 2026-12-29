"use client";
// Peças visuais reaproveitadas em todas as telas.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, MoreVertical, X } from "lucide-react";
import { MESES, nomeMes, partes, reais, somarMeses } from "@/lib/formato";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={cx("rounded-[25px] bg-superficie sombra", onClick && "cursor-pointer", className)}>
      {children}
    </div>
  );
}

/** Card de resumo: bolinha colorida com ícone + título + valor + seta (Saldo atual, Receitas...). */
export function CardResumo({
  titulo, valor, cor, icone, href, onClick, seta = true, texto,
}: {
  titulo: string; valor?: number; cor: string; icone: ReactNode; href?: string; onClick?: () => void; seta?: boolean; texto?: string;
}) {
  const conteudo = (
    <Card className="flex h-[96px] items-center gap-4 px-5 transition hover:brightness-[0.99]" onClick={onClick}>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white" style={{ background: cor }}>
        {icone}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between text-[15px] text-suave">
          <span className="truncate">{titulo}</span>
          {seta && <ChevronRight size={16} className="shrink-0 opacity-60" />}
        </div>
        <div className="truncate font-titulo text-[20px] font-bold">{texto ?? reais(valor ?? 0)}</div>
      </div>
    </Card>
  );
  return href ? <Link href={href}>{conteudo}</Link> : conteudo;
}

/** Card lateral (direita) com valor e bolinha à direita: "Saldo atual", "Limite disponível"... */
export function CardLateral({ titulo, valor, texto, cor, icone, seta }: { titulo: string; valor?: number; texto?: string; cor: string; icone: ReactNode; seta?: boolean }) {
  return (
    <Card className="flex items-center justify-between px-5 py-4">
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-[13px] text-suave">
          {titulo} {seta && <ChevronRight size={12} />}
        </div>
        <div className="mt-1 truncate font-titulo text-[20px] font-bold">{texto ?? reais(valor ?? 0)}</div>
      </div>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: cor }}>
        {icone}
      </span>
    </Card>
  );
}

/** ‹ (Dezembro 2026) › */
export function SeletorMes({ mes, onChange, cor = "#6515DD", rotulo }: { mes: string; onChange: (m: string) => void; cor?: string; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  const { ano } = partes(mes + "-01");
  return (
    <div className="relative flex items-center justify-center gap-4">
      <button aria-label="Mês anterior" onClick={() => onChange(somarMeses(mes, -1))} className="rounded-full p-1 hover:bg-black/5" style={{ color: cor }}>
        <ChevronLeft size={22} />
      </button>
      <button
        onClick={() => setAberto((a) => !a)}
        className="rounded-full border-[1.5px] px-4 py-1.5 text-[14px]"
        style={{ borderColor: cor, color: cor }}
      >
        {rotulo ?? (
          <>
            <b>{nomeMes(mes)}</b> {ano}
          </>
        )}
      </button>
      <button aria-label="Próximo mês" onClick={() => onChange(somarMeses(mes, 1))} className="rounded-full p-1 hover:bg-black/5" style={{ color: cor }}>
        <ChevronRight size={22} />
      </button>
      {aberto && <EscolherMes mes={mes} cor={cor} onEscolher={(m) => { onChange(m); setAberto(false); }} onFechar={() => setAberto(false)} />}
    </div>
  );
}

function EscolherMes({ mes, cor, onEscolher, onFechar }: { mes: string; cor: string; onEscolher: (m: string) => void; onFechar: () => void }) {
  const [ano, setAno] = useState(partes(mes + "-01").ano);
  const ref = useFora<HTMLDivElement>(onFechar);
  return (
    <div ref={ref} className="absolute top-11 z-40 w-[280px] rounded-2xl bg-superficie p-4 sombra-2">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setAno(ano - 1)} className="p-1"><ChevronLeft size={18} /></button>
        <b>{ano}</b>
        <button onClick={() => setAno(ano + 1)} className="p-1"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MESES.map((m, i) => {
          const ref = `${ano}-${String(i + 1).padStart(2, "0")}`;
          const sel = ref === mes;
          return (
            <button
              key={m}
              onClick={() => onEscolher(ref)}
              className="rounded-full py-1.5 text-[13px] capitalize"
              style={sel ? { background: cor, color: "#fff" } : undefined}
            >
              {m.slice(0, 3)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Fecha ao clicar fora. */
export function useFora<T extends HTMLElement>(onFora: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onFora();
    };
    const k = (e: KeyboardEvent) => e.key === "Escape" && onFora();
    setTimeout(() => document.addEventListener("mousedown", h), 0);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", k);
    };
  }, [onFora]);
  return ref;
}

export function Modal({
  aberto, onFechar, titulo, children, largura = 460, rodape, voltar,
}: {
  aberto: boolean; onFechar: () => void; titulo?: ReactNode; children: ReactNode; largura?: number; rodape?: ReactNode; voltar?: () => void;
}) {
  useEffect(() => {
    if (!aberto) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div
        className="max-h-[94dvh] w-full overflow-y-auto rounded-t-[22px] bg-superficie p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sombra-2 transition-all sm:max-h-[92vh] sm:rounded-[20px] sm:p-6"
        style={{ maxWidth: largura }}
      >
        {(titulo || voltar) && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {voltar && (
                <button onClick={voltar} className="text-suave" aria-label="Voltar">
                  <ChevronLeft size={20} />
                </button>
              )}
              <h2 className="text-[20px] font-medium">{titulo}</h2>
            </div>
            <button onClick={onFechar} aria-label="Fechar" className="text-suave hover:text-texto">
              <X size={18} />
            </button>
          </div>
        )}
        {children}
        {rodape && <div className="mt-6 flex items-center justify-end gap-3">{rodape}</div>}
      </div>
    </div>
  );
}

export function Botao({
  children, onClick, cor = "#6515DD", tipo = "cheio", desativado, className, type = "button",
}: {
  children: ReactNode; onClick?: () => void; cor?: string; tipo?: "cheio" | "texto" | "contorno"; desativado?: boolean; className?: string; type?: "button" | "submit";
}) {
  const estilo =
    tipo === "cheio"
      ? { background: desativado ? "#e0e0e0" : cor, color: desativado ? "#9e9e9e" : "#fff" }
      : tipo === "contorno"
        ? { border: `1.5px solid ${cor}`, color: cor }
        : { color: desativado ? "#bdbdbd" : cor };
  return (
    <button
      type={type}
      disabled={desativado}
      onClick={onClick}
      style={estilo}
      className={cx(
        "rounded-full px-5 py-2.5 text-[12.5px] font-bold uppercase tracking-wide transition",
        tipo === "cheio" && !desativado && "hover:brightness-110 sombra",
        tipo !== "cheio" && !desativado && "hover:bg-black/5",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Botão redondo branco com ícone (ações do topo das telas). */
export function BotaoRedondo({ children, onClick, titulo, cor }: { children: ReactNode; onClick?: () => void; titulo?: string; cor?: string }) {
  return (
    <button
      title={titulo}
      aria-label={titulo}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-full bg-superficie sombra hover:brightness-95"
      style={{ color: cor }}
    >
      {children}
    </button>
  );
}

export function Toggle({ ligado, onChange, cor = "#6515DD" }: { ligado: boolean; onChange: (v: boolean) => void; cor?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      onClick={() => onChange(!ligado)}
      className="relative h-[14px] w-[34px] shrink-0 rounded-full transition"
      style={{ background: ligado ? cor + "80" : "#bdbdbd" }}
    >
      <span
        className="absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full sombra transition-all"
        style={{ left: ligado ? 16 : -2, background: ligado ? cor : "#f5f5f5" }}
      />
    </button>
  );
}

export function Chip({ children, cor, ativo, onClick }: { children: ReactNode; cor: string; ativo?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full px-3 py-1 text-[12px] transition"
      style={ativo ? { background: cor, color: "#fff" } : { background: "#e0e0e0", color: "#444" }}
    >
      {children}
    </button>
  );
}

/** Pílula com borda colorida e ícone (categoria/conta escolhida dentro do formulário). */
export function Pilula({ children, cor }: { children: ReactNode; cor: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px]" style={{ borderColor: cor }}>
      {children}
    </span>
  );
}

export interface ItemMenu {
  rotulo: string;
  icone?: ReactNode;
  onClick: () => void;
  perigo?: boolean;
}

/** Menu ⋮ de ações. */
export function MenuAcoes({ itens, icone, alinhar = "direita", botao }: { itens: ItemMenu[]; icone?: ReactNode; alinhar?: "direita" | "esquerda"; botao?: ReactNode }) {
  // posição fixa calculada a partir do botão: o menu não é cortado por cards/tabelas com overflow escondido
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const ref = useFora<HTMLDivElement>(() => setPos(null));
  const alternar = (ev: React.MouseEvent) => {
    if (pos) return setPos(null);
    const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    const alturaMenu = itens.length * 38 + 16;
    const top = r.bottom + 4 + alturaMenu > window.innerHeight ? Math.max(8, r.top - 4 - alturaMenu) : r.bottom + 4;
    setPos(alinhar === "direita" ? { top, right: window.innerWidth - r.right } : { top, left: r.left });
  };
  useEffect(() => {
    if (!pos) return;
    const fechar = () => setPos(null);
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [pos]);
  return (
    <div className="relative" ref={ref}>
      {botao ? (
        <span onClick={alternar}>{botao}</span>
      ) : (
        <button aria-label="Ações" onClick={alternar} className="rounded-full p-1.5 text-suave hover:bg-black/5">
          {icone ?? <MoreVertical size={16} />}
        </button>
      )}
      {pos && (
        <div className="fixed z-50 min-w-[200px] rounded-xl bg-superficie py-1.5 sombra-2" style={pos}>
          {itens.map((i) => (
            <button
              key={i.rotulo}
              onClick={() => {
                setPos(null);
                i.onClick();
              }}
              className={cx("flex w-full items-center gap-3 px-4 py-2 text-left text-[13.5px] hover:bg-black/5", i.perigo && "text-despesa")}
            >
              <span className="text-suave">{i.icone}</span>
              {i.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Botão-pílula roxo com ▾ que abre um menu (ex.: "Todas", "Planejamento Mensal", "Categoria de Despesas"). */
export function SeletorPilula({ rotulo, cor = "#6515DD", opcoes, onEscolher }: { rotulo: string; cor?: string; opcoes: { id: string; rotulo: string }[]; onEscolher: (id: string) => void }) {
  return (
    <MenuAcoes
      alinhar="esquerda"
      botao={
        <button className="flex items-center gap-2 rounded-full px-5 py-2.5 font-titulo text-[16px] font-bold text-white sombra" style={{ background: cor }}>
          <ChevronDown size={16} /> {rotulo}
        </button>
      }
      itens={opcoes.map((o) => ({ rotulo: o.rotulo, onClick: () => onEscolher(o.id) }))}
    />
  );
}

export function Confirmar({
  aberto, titulo, children, onConfirmar, onFechar, rotulo = "Deletar", cor = "#F44336",
}: {
  aberto: boolean; titulo: string; children: ReactNode; onConfirmar: () => void; onFechar: () => void; rotulo?: string; cor?: string;
}) {
  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo={titulo} largura={420}>
      <div className="text-[13px]">{children}</div>
      <div className="mt-6 flex justify-between">
        <Botao tipo="contorno" cor={cor} onClick={onFechar}>Cancelar</Botao>
        <Botao cor={cor} onClick={() => { onConfirmar(); onFechar(); }}>{rotulo}</Botao>
      </div>
    </Modal>
  );
}

/** Tela vazia com ilustração simples. */
export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <svg width="140" height="110" viewBox="0 0 140 110" fill="none" aria-hidden>
        <rect x="18" y="62" width="16" height="36" rx="2" fill="#6515DD" opacity=".85" />
        <rect x="40" y="50" width="16" height="48" rx="2" fill="#6515DD" opacity=".6" />
        <rect x="62" y="72" width="16" height="26" rx="2" fill="#6515DD" opacity=".85" />
        <circle cx="104" cy="30" r="14" fill="#1d1d4f" />
        <path d="M98 46h14l6 36h-8l-4-22-6 22h-8z" fill="#3ec7a6" />
        <path d="M95 46l-10 10" stroke="#f6c344" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <p className="mt-4 text-[15px] font-medium">{titulo}</p>
      {texto && <p className="mt-1 text-[13px] text-suave">{texto}</p>}
      {acao && <div className="mt-5 flex flex-col items-center gap-3">{acao}</div>}
    </div>
  );
}

/** Campo de valor que digita em centavos: "100" → R$ 1,00. */
export function InputValor({
  valor, onChange, cor, grande = true, autoFocus, placeholder,
}: {
  valor: number; onChange: (c: number) => void; cor: string; grande?: boolean; autoFocus?: boolean; placeholder?: string;
}) {
  return (
    <input
      inputMode="numeric"
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={reais(valor)}
      onChange={(e) => {
        const dig = e.target.value.replace(/\D/g, "").slice(0, 13);
        onChange(Number(dig || "0"));
      }}
      onKeyDown={(e) => {
        if (e.key === "Backspace" && e.currentTarget.selectionStart === e.currentTarget.value.length) {
          e.preventDefault();
          onChange(Math.floor(valor / 10));
        }
      }}
      className={cx("w-full bg-transparent outline-none", grande ? "text-[22px]" : "text-[15px]")}
      style={{ color: cor }}
    />
  );
}

/** Linha de formulário: ícone à esquerda + conteúdo + linha embaixo. */
export function Linha({ icone, children, cor, erro }: { icone?: ReactNode; children: ReactNode; cor?: string; erro?: string }) {
  return (
    <div className="py-1">
      <div className="flex min-h-[44px] items-center gap-4 border-b-[1.5px]" style={{ borderColor: cor ?? "var(--linha)" }}>
        {icone && <span className="w-5 shrink-0 text-suave">{icone}</span>}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {erro && <p className="mt-0.5 text-[11px] text-[#ff6f00]">{erro}</p>}
    </div>
  );
}

/** Select de verdade, estilizado como linha (com conteúdo customizado mostrado). */
export function SelectLinha<T extends string>({
  valor, onChange, opcoes, placeholder, mostrar,
}: {
  valor: T | "" | undefined; onChange: (v: T) => void; opcoes: { id: T; rotulo: string; grupo?: string }[]; placeholder?: string; mostrar?: ReactNode;
}) {
  const grupos = [...new Set(opcoes.map((o) => o.grupo ?? ""))];
  return (
    <div className="relative flex items-center">
      <div className="pointer-events-none flex-1 truncate text-[13px]">
        {valor ? mostrar ?? opcoes.find((o) => o.id === valor)?.rotulo : <span className="text-suave">{placeholder}</span>}
      </div>
      <ChevronDown size={16} className="pointer-events-none text-suave" />
      <select
        value={valor ?? ""}
        onChange={(e) => onChange(e.target.value as T)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="" disabled>{placeholder ?? "Escolher"}</option>
        {grupos.map((g) =>
          g ? (
            <optgroup key={g} label={g}>
              {opcoes.filter((o) => o.grupo === g).map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)}
            </optgroup>
          ) : (
            opcoes.filter((o) => !o.grupo).map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)
          ),
        )}
      </select>
    </div>
  );
}

/** Aviso rápido no canto (toast). */
let avisar: (t: string) => void = () => {};
export function aviso(texto: string) {
  avisar(texto);
}
export function Avisos() {
  const [lista, setLista] = useState<{ id: number; texto: string }[]>([]);
  useEffect(() => {
    avisar = (texto) => {
      const id = Date.now() + Math.random();
      setLista((l) => [...l, { id, texto }]);
      setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), 3000);
    };
  }, []);
  return (
    <div className="fixed right-6 top-5 z-[60] flex flex-col gap-2">
      {lista.map((a) => (
        <div key={a.id} className="flex items-center gap-2 rounded-lg bg-[#43a68b] px-4 py-3 text-[13px] text-white sombra-2">
          ✓ {a.texto}
        </div>
      ))}
    </div>
  );
}

/** Tabela no padrão (cabeçalho cinza). */
export function Tabela({ cabecalho, children }: { cabecalho: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className="bg-cabecalho text-left text-[12.5px] font-medium">{cabecalho}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function TituloPagina({ children, direita }: { children: ReactNode; direita?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-[26px] font-bold md:text-[32px]">{children}</h1>
      {direita && <div className="flex items-center gap-3">{direita}</div>}
    </div>
  );
}
