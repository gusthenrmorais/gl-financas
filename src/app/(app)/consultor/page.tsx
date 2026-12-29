"use client";
// Consultor: "posso comprar?". Responde na hora com os limites do mês; nada sai do aparelho.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Check, CircleAlert, CircleX, Plus, Sparkles } from "lucide-react";
import { useEstado, useUI } from "@/lib/ui-estado";
import { avaliar, caixasVigentes, responder, type Caixa, type Pendente, type RespostaConsultor, type Tom } from "@/lib/limites";
import { hoje, mesAtual, nomeMes, reais } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import { Card, cx, TituloPagina } from "@/components/ui";
import { BarraProgresso, corDoUso } from "@/components/gestao/comum";

type Msg = { de: "eu"; texto: string } | { de: "gl"; r: RespostaConsultor };

const EXEMPLOS = ["Como estão os limites?", "Quanto sobra no supermercado?", "Posso gastar 150 num jantar?", "Posso comprar um presente de 300 em 3x?"];
const TONS: Record<Tom, { cor: string; icone: typeof Check }> = {
  sim: { cor: "#2E7D32", icone: Check },
  cuidado: { cor: "#B26A00", icone: CircleAlert },
  nao: { cor: "#D32F2F", icone: CircleX },
  neutro: { cor: "#6515DD", icone: Sparkles },
};

export default function Pagina() {
  const estado = useEstado();
  const abrirForm = useUI((s) => s.abrirForm);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const caixas = useMemo(() => caixasVigentes(estado, mesAtual()), [estado]);
  const ultima = msgs[msgs.length - 1];
  const pendente = ultima?.de === "gl" ? ultima.r.pendente : undefined;

  useEffect(() => {
    if (msgs.length) fim.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs]);

  function perguntar(t: string) {
    const limpo = t.trim();
    if (!limpo) return;
    setMsgs((m) => [...m, { de: "eu", texto: limpo }, { de: "gl", r: responder(estado, limpo, hoje(), pendente) }]);
    setTexto("");
  }

  function escolher(c: Caixa, p: Pendente) {
    if (!p.valor) return;
    const r = avaliar(estado, hoje(), { ...p, valor: p.valor, caixaId: c.categoriaId });
    setMsgs((m) => [...m, { de: "eu", texto: c.nome }, { de: "gl", r }]);
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1">
        <TituloPagina>Posso comprar?</TituloPagina>
        <Card className="flex min-h-[55vh] flex-col p-4 md:p-6">
          <div className="flex flex-1 flex-col gap-4" role="log" aria-live="polite">
            <p className="text-[14px] text-suave">Escreva o que quer comprar e o valor. Eu confiro o limite do mês e digo se cabe.</p>
            {msgs.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {EXEMPLOS.map((e) => (
                  <Opcao key={e} onClick={() => perguntar(e)}>{e}</Opcao>
                ))}
              </div>
            )}
            {msgs.map((m, i) =>
              m.de === "eu" ? (
                <div key={i} className="max-w-[85%] self-end break-words rounded-2xl rounded-br-md bg-roxo px-4 py-2.5 text-[15px] text-white">{m.texto}</div>
              ) : (
                <Resposta
                  key={i}
                  r={m.r}
                  opcoes={i === msgs.length - 1 && m.r.escolher ? caixas : []}
                  onEscolher={(c) => m.r.pendente && escolher(c, m.r.pendente)}
                  onLancar={
                    m.r.compra && m.r.compra.parcelas === 1
                      ? () => abrirForm({ tipo: "cartao", padrao: { valor: m.r.compra!.valor, categoriaId: m.r.compra!.categoriaId } })
                      : undefined
                  }
                />
              ),
            )}
          </div>
          <form
            className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] mt-5 flex items-center gap-2 rounded-full border border-linha bg-superficie py-1.5 pl-4 pr-1.5 focus-within:border-roxo md:bottom-4"
            onSubmit={(e) => {
              e.preventDefault();
              perguntar(texto);
            }}
          >
            <input
              aria-label="Sua pergunta"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={pendente && !pendente.valor ? "Quanto custa?" : "Ex.: tênis de 300 reais"}
              enterKeyHint="send"
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none"
            />
            <button type="submit" aria-label="Perguntar" disabled={!texto.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-roxo text-white disabled:opacity-40">
              <ArrowUp size={19} />
            </button>
          </form>
          <div ref={fim} className="scroll-mb-28" />
        </Card>
      </div>

      <Card className="w-full p-5 lg:mt-[72px] lg:w-[320px]">
        <h2 className="mb-4 text-[16px] font-bold">Limites de {nomeMes(mesAtual(), false)}</h2>
        <Barras caixas={caixas} />
        {!caixas.length && <p className="text-[13px] text-suave">Defina os limites na tela Planejamento.</p>}
      </Card>
    </div>
  );
}

function Opcao({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-full border border-linha px-3.5 py-2 text-left text-[13.5px] text-roxo hover:border-roxo">
      {children}
    </button>
  );
}

function Resposta({ r, opcoes, onEscolher, onLancar }: { r: RespostaConsultor; opcoes: Caixa[]; onEscolher: (c: Caixa) => void; onLancar?: () => void }) {
  const { cor, icone: I } = TONS[r.tom];
  return (
    <div className="max-w-[560px] self-start rounded-2xl rounded-bl-md bg-fundo px-4 py-3.5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ background: cor }}><I size={14} strokeWidth={2.6} /></span>
        <div className="min-w-0">
          <p className="text-[16px] font-bold">{r.titulo}</p>
          {r.linhas.map((l) => (
            <p key={l} className="mt-1 text-[14px] leading-relaxed">{l}</p>
          ))}
        </div>
      </div>
      {r.caixas.length > 0 && <div className="mt-4"><Barras caixas={r.caixas} rotulo={r.compra ? "com a compra" : undefined} /></div>}
      {opcoes.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {opcoes.map((c) => (
            <Opcao key={c.categoriaId} onClick={() => onEscolher(c)}>{c.nome}</Opcao>
          ))}
        </div>
      )}
      {onLancar && r.tom !== "nao" && (
        <button onClick={onLancar} className="mt-3 flex items-center gap-1.5 py-1 text-[13.5px] font-bold text-roxo"><Plus size={15} /> Comprei, quero lançar no cartão</button>
      )}
    </div>
  );
}

function Barras({ caixas, rotulo }: { caixas: Caixa[]; rotulo?: string }) {
  return (
    <div className="flex flex-col gap-3.5">
      {caixas.map((c) => {
        const pct = c.valor ? c.gasto / c.valor : 1;
        const resta = c.valor - c.gasto;
        return (
          <div key={c.categoriaId} className="flex items-center gap-3">
            <BolaIcone icone={c.icone} cor={c.cor} size={30} />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap justify-between gap-x-2 text-[13px]">
                <span className="font-medium">{c.nome}{rotulo && <span className="text-suave"> ({rotulo})</span>}</span>
                <span className={cx(resta < 0 ? "font-bold text-despesa" : "text-suave")}>{resta >= 0 ? `restam ${reais(resta)}` : `passou ${reais(-resta)}`}</span>
              </div>
              <BarraProgresso pct={pct} cor={corDoUso(pct)} altura={7} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
