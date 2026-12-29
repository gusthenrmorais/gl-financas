"use client";
// Peças só das telas de gestão (planejamento, relatórios, objetivos, categorias, tags, configurações).
import { useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { CORES, ICONES, Icone } from "@/lib/icones";
import { cx } from "@/components/ui";

/** Cor da barra de progresso conforme o quanto já foi usado (verde → amarelo → vermelho). */
export function corDoUso(pct: number): string {
  if (pct >= 1) return "#F44336";
  if (pct >= 0.75) return "#FFB300";
  return "#4CAF50";
}

export function BarraProgresso({ pct, cor, altura = 8 }: { pct: number; cor: string; altura?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-black/10" style={{ height: altura }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, background: cor }} />
    </div>
  );
}

/** Grade de cores (CORES) com marcação na escolhida. */
export function SeletorCor({ valor, onChange }: { valor: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CORES.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Cor ${c}`}
          onClick={() => onChange(c)}
          className="flex h-7 w-7 items-center justify-center rounded-full"
          style={{ background: c, outline: valor === c ? `2px solid ${c}` : undefined, outlineOffset: 2 }}
        >
          {valor === c && <Check size={14} color="#fff" />}
        </button>
      ))}
    </div>
  );
}

/** Grade de ícones (ICONES). */
export function SeletorIcone({ valor, onChange, cor }: { valor: string; onChange: (i: string) => void; cor: string }) {
  return (
    <div className="grid max-h-[180px] grid-cols-8 gap-1.5 overflow-y-auto pr-1">
      {Object.keys(ICONES).map((k) => {
        const sel = valor === k;
        return (
          <button
            key={k}
            type="button"
            title={k}
            onClick={() => onChange(k)}
            className={cx("flex h-9 w-9 items-center justify-center rounded-full transition", !sel && "hover:bg-black/5")}
            style={sel ? { background: cor } : undefined}
          >
            <Icone nome={k} size={17} color={sel ? "#fff" : undefined} />
          </button>
        );
      })}
    </div>
  );
}

/** Abas largas em pílula (ativa preenchida). */
export function AbasLargas<T extends string>({
  abas, ativa, onChange, cor = "#6515DD", className,
}: {
  abas: { id: T; rotulo: ReactNode; titulo?: string }[]; ativa: T; onChange: (id: T) => void; cor?: string; className?: string;
}) {
  return (
    <div className={cx("flex rounded-full bg-superficie p-0 sombra", className)}>
      {abas.map((a) => (
        <button
          key={a.id}
          type="button"
          title={a.titulo}
          aria-label={a.titulo}
          onClick={() => onChange(a.id)}
          className="flex min-w-0 flex-1 items-center justify-center rounded-full px-2 py-2 text-center text-[12px] font-medium leading-tight transition sm:px-4 sm:text-[12.5px]"
          style={a.id === ativa ? { background: cor, color: "#fff" } : { color: "var(--texto)" }}
        >
          {a.rotulo}
        </button>
      ))}
    </div>
  );
}

/** Busca que abre a partir de um botão redondo. */
export function Busca({ valor, onChange, placeholder = "Buscar" }: { valor: string; onChange: (v: string) => void; placeholder?: string }) {
  const [aberta, setAberta] = useState(!!valor);
  if (!aberta)
    return (
      <button
        title="Buscar"
        aria-label="Buscar"
        onClick={() => setAberta(true)}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-superficie sombra hover:brightness-95"
      >
        <Search size={17} />
      </button>
    );
  return (
    <div className="flex h-10 items-center gap-2 rounded-full bg-superficie px-3 sombra">
      <Search size={16} className="text-suave" />
      <input
        autoFocus
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-40 bg-transparent text-[13px] outline-none"
      />
      <button
        aria-label="Fechar busca"
        onClick={() => {
          onChange("");
          setAberta(false);
        }}
        className="text-suave"
      >
        <X size={15} />
      </button>
    </div>
  );
}

/** ‹ (rótulo) › que anda de `passo` em `passo` (usado nos intervalos dos relatórios). */
export function SeletorPasso({ rotulo, onAnterior, onProximo, cor = "#6515DD" }: { rotulo: ReactNode; onAnterior: () => void; onProximo: () => void; cor?: string }) {
  return (
    <div className="flex items-center justify-center gap-4">
      <button aria-label="Anterior" onClick={onAnterior} className="rounded-full p-1 hover:bg-black/5" style={{ color: cor }}>
        <ChevronLeft size={22} />
      </button>
      <span className="rounded-full border-[1.5px] px-4 py-1.5 text-[14px]" style={{ borderColor: cor, color: cor }}>
        {rotulo}
      </span>
      <button aria-label="Próximo" onClick={onProximo} className="rounded-full p-1 hover:bg-black/5" style={{ color: cor }}>
        <ChevronRight size={22} />
      </button>
    </div>
  );
}

/** Campo de texto simples no padrão de linha. */
export function CampoTexto({
  rotulo, valor, onChange, placeholder, tipo = "text", autoFocus,
}: {
  rotulo: string; valor: string; onChange: (v: string) => void; placeholder?: string; tipo?: string; autoFocus?: boolean;
}) {
  return (
    <label className="block py-1">
      <span className="text-[11.5px] text-suave">{rotulo}</span>
      <input
        type={tipo}
        autoFocus={autoFocus}
        value={valor}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="block w-full border-b-[1.5px] border-linha bg-transparent py-1.5 text-[14px] outline-none focus:border-roxo"
      />
    </label>
  );
}

/** Checkbox roxo quadrado. */
export function Caixa({ marcada, cor = "#6515DD" }: { marcada: boolean; cor?: string }) {
  return (
    <span
      className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] border-2"
      style={{ borderColor: marcada ? cor : "#9e9e9e", background: marcada ? cor : "transparent" }}
    >
      {marcada && <Check size={13} color="#fff" strokeWidth={3} />}
    </span>
  );
}
