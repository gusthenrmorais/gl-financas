"use client";
// Peças visuais das telas de Contas, Cartões e Fatura.
import { useState, type ReactNode } from "react";
import { Check, CreditCard, Info } from "lucide-react";
import type { Bandeira, Cartao, Estado } from "@/lib/tipos";
import { INSTITUICOES } from "@/lib/inicial";
import { CORES } from "@/lib/icones";
import { hoje, MESES, partes } from "@/lib/formato";
import { datasFatura, statusFatura, type StatusFatura } from "@/lib/calculos";

export const ROXO = "#6515DD";
export const VERDE_CARTAO = "#00796B";
export const RECEITA = "#4CAF50";
export const DESPESA = "#F44336";

export function instituicaoDe(id: string) {
  return INSTITUICOES.find((i) => i.id === id) ?? INSTITUICOES[INSTITUICOES.length - 1];
}

/** Cor clara pede texto escuro (ex.: amarelo do BB). */
function corDoTexto(fundo: string): string {
  const h = fundo.replace("#", "");
  if (h.length !== 6) return "#fff";
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 186 ? "#1d1d4f" : "#fff";
}

/** Bolinha com a cor e a sigla da instituição (no lugar do logo do banco). */
export function BolaInstituicao({ id, size = 24 }: { id: string; size?: number }) {
  const i = instituicaoDe(id);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-titulo font-bold"
      style={{ background: i.cor, color: corDoTexto(i.cor), width: size, height: size, fontSize: Math.max(8, size * (i.sigla.length > 2 ? 0.3 : 0.4)) }}
    >
      {i.sigla}
    </span>
  );
}

/** Ícone simples da bandeira do cartão. */
export function IconeBandeira({ bandeira, size = 22 }: { bandeira: Bandeira; size?: number }) {
  const h = Math.round(size * 0.7);
  if (bandeira === "mastercard")
    return (
      <svg width={size} height={h} viewBox="0 0 32 20" aria-label="Mastercard">
        <circle cx="11" cy="10" r="9" fill="#EB001B" />
        <circle cx="21" cy="10" r="9" fill="#F79E1B" fillOpacity=".9" />
        <path d="M16 2.6a9 9 0 0 1 0 14.8 9 9 0 0 1 0-14.8z" fill="#FF5F00" />
      </svg>
    );
  if (bandeira === "visa")
    return (
      <svg width={size} height={h} viewBox="0 0 32 20" aria-label="Visa">
        <text x="16" y="15" textAnchor="middle" fontSize="12" fontWeight="900" fontStyle="italic" fill="#1A1F71" fontFamily="Arial, sans-serif">VISA</text>
      </svg>
    );
  if (bandeira === "elo")
    return (
      <svg width={size} height={h} viewBox="0 0 32 20" aria-label="Elo">
        <rect width="32" height="20" rx="4" fill="#111" />
        <text x="16" y="14.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff" fontFamily="Arial, sans-serif">elo</text>
        <circle cx="6" cy="10" r="1.6" fill="#FFCB05" />
        <circle cx="26" cy="10" r="1.6" fill="#EF4123" />
      </svg>
    );
  if (bandeira === "amex")
    return (
      <svg width={size} height={h} viewBox="0 0 32 20" aria-label="American Express">
        <rect width="32" height="20" rx="3" fill="#2E77BC" />
        <text x="16" y="13.5" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#fff" fontFamily="Arial, sans-serif">AMEX</text>
      </svg>
    );
  if (bandeira === "hipercard")
    return (
      <svg width={size} height={h} viewBox="0 0 32 20" aria-label="Hipercard">
        <rect width="32" height="20" rx="3" fill="#B3131B" />
        <text x="16" y="13.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff" fontFamily="Arial, sans-serif">Hiper</text>
      </svg>
    );
  return <CreditCard size={size * 0.8} color={VERDE_CARTAO} aria-label="Cartão" />;
}

/** ⓘ com balão ao passar o mouse. */
export function Dica({ texto }: { texto: string }) {
  return (
    <span className="group relative inline-flex cursor-help text-suave" aria-label={texto}>
      <Info size={13} />
      <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden w-max max-w-[220px] -translate-x-1/2 rounded-md bg-[#424242] px-2 py-1 text-[11px] text-white group-hover:block">
        {texto}
      </span>
    </span>
  );
}

/** "2026-11-30" → "30 de novembro" */
export function diaEMes(data: string): string {
  const { mes, dia } = partes(data);
  return `${dia} de ${MESES[mes - 1]}`;
}

/** Status pra mostrar (fatura vazia vira aberta/fechada conforme a data). */
export function statusVisivel(e: Estado, c: Cartao, fatura: string): Exclude<StatusFatura, "vazia"> {
  const s = statusFatura(e, c, fatura);
  if (s !== "vazia") return s;
  return hoje() >= datasFatura(c, fatura).fechamento ? "fechada" : "aberta";
}

export const ROTULO_STATUS: Record<Exclude<StatusFatura, "vazia">, string> = {
  aberta: "Fatura aberta",
  fechada: "Fatura fechada",
  paga: "Fatura paga",
};

/** Bolinhas de cor + botão OUTROS com a paleta inteira. */
export function SeletorCor({ valor, onChange, sugeridas, cor }: { valor: string; onChange: (c: string) => void; sugeridas: string[]; cor: string }) {
  const [outros, setOutros] = useState(false);
  const lista = [...new Set(sugeridas.map((c) => c.toUpperCase()))];
  if (!lista.includes(valor.toUpperCase())) lista.push(valor.toUpperCase());
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5">
        {lista.map((c) => (
          <BolinhaCor key={c} cor={c} sel={c === valor.toUpperCase()} onClick={() => onChange(c)} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOutros((o) => !o)}
        className="mt-3 rounded-full bg-cabecalho px-3 py-1 text-[11px] font-bold uppercase sombra"
        style={outros ? { color: cor } : undefined}
      >
        Outros
      </button>
      {outros && (
        <div className="mt-3 flex flex-wrap gap-2">
          {CORES.map((c) => (
            <BolinhaCor key={c} cor={c} sel={c.toUpperCase() === valor.toUpperCase()} size={24} onClick={() => { onChange(c.toUpperCase()); setOutros(false); }} />
          ))}
        </div>
      )}
    </div>
  );
}

function BolinhaCor({ cor, sel, onClick, size = 28 }: { cor: string; sel: boolean; onClick: () => void; size?: number }) {
  return (
    <button
      type="button"
      aria-label={`Cor ${cor}`}
      onClick={onClick}
      className="flex items-center justify-center rounded-full transition hover:scale-110"
      style={{ background: cor, width: size, height: size }}
    >
      {sel && <Check size={size * 0.6} color="#fff" strokeWidth={3} />}
    </button>
  );
}

/** Rótulo pequeno cinza acima de um campo. */
export function Rotulo({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[12px] text-suave">{children}</p>;
}

/** Rodapé dos cards ("ADICIONAR DESPESA", "PAGAR FATURA"). */
export function RodapeCard({ children, cor, onClick, desativado }: { children: ReactNode; cor: string; onClick?: () => void; desativado?: boolean }) {
  return (
    <div className="mt-auto border-t border-linha px-5 py-3 text-right">
      <button
        type="button"
        disabled={desativado}
        onClick={(ev) => {
          ev.stopPropagation();
          onClick?.();
        }}
        className="rounded-full px-3 py-1 text-[12px] font-medium uppercase tracking-wide hover:bg-black/5 disabled:cursor-default disabled:hover:bg-transparent"
        style={{ color: desativado ? "#9e9e9e" : cor }}
      >
        {children}
      </button>
    </div>
  );
}

/** Card de "Nova conta" / "Novo cartão de crédito". */
export function CardNovo({ texto, cor, onClick }: { texto: string; cor: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[172px] flex-col items-center justify-center gap-3 rounded-[25px] bg-superficie sombra transition hover:brightness-[0.98]"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] text-[22px] font-light" style={{ borderColor: cor, color: cor }}>
        +
      </span>
      <span className="font-titulo text-[15px] font-medium" style={{ color: cor }}>{texto}</span>
    </button>
  );
}

/** Paginação "‹ 1 ›" (decorativa, igual ao original). */
export function Paginacao() {
  return (
    <div className="mt-4 flex items-center gap-3 text-[12px] text-suave">
      <span className="opacity-60">‹</span>
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/10 text-texto">1</span>
      <span className="opacity-60">›</span>
    </div>
  );
}
