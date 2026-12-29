"use client";
// Pop-up que pergunta, uma por vez, as movimentações do extrato que o GL não reconheceu. No fim, compara os saldos.
import { useMemo, useState } from "react";
import { ArrowRight, Check, CircleAlert } from "lucide-react";
import { useEstado } from "@/lib/ui-estado";
import { DIAS_SEMANA_LONGOS, dataBR, diaDaSemana, reais } from "@/lib/formato";
import { ehReceita, listaCategorias } from "@/lib/robo";
import { categoriaParaNome, chaveDe, parecidos, sugerir, type Mov, type Regra } from "@/lib/conciliacao";
import type { Transacao } from "@/lib/tipos";
import { supabase } from "@/lib/sync";
import { aviso, Botao, cx, Modal } from "@/components/ui";
import { BarraProgresso } from "@/components/gestao/comum";

export interface LinhaExtrato {
  id: string; conta_id: string; data: string; valor: number; contraparte: string; descricao: string; meio: string; situacao: string;
  acao: { tipo: string; nome?: string } | null; respondido_por: string | null; dados: { mov: Mov };
}
export interface ResultadoBanco { em: string; banco: number; app: number }

export const ROTULO_MEIO: Record<string, string> = { pix: "Pix", credito: "Crédito", debito: "Débito", boleto: "Boleto", ted: "Transferência", outro: "Conta" };

export async function api(caminho: string, metodo = "GET", corpo?: unknown) {
  const { data } = await supabase().auth.getSession();
  const r = await fetch(caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}`, "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro ?? `Erro ${r.status}`);
  return j;
}

const diaLongo = (d: string) => `${dataBR(d)}, ${DIAS_SEMANA_LONGOS[diaDaSemana(d)].toLowerCase()}`;

export function Duvidas({ fila, contas, regras, resultado, onAtualizar, onFechar }: {
  fila: LinhaExtrato[]; contas: { id: string; destino: string | null }[]; regras: Regra[]; resultado?: ResultadoBanco;
  onAtualizar: () => Promise<void>; onFechar: () => void;
}) {
  const [itens] = useState(fila); // a lista não muda enquanto a pessoa responde
  const [i, setI] = useState(0);
  const [aprendidas, setAprendidas] = useState<Regra[]>([]);
  const [usados, setUsados] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [mudou, setMudou] = useState(false);
  const atual = itens[i];

  async function responder(corpo: Record<string, unknown>, linha: LinhaExtrato) {
    setOcupado(true);
    try {
      await api("/api/banco/responder", "POST", { extratoId: linha.id, ...corpo });
      setMudou(true);
      const m = linha.dados.mov;
      if (typeof corpo.nome === "string" && !m.generico) setAprendidas((a) => [{ chave: chaveDe(m), nome: corpo.nome as string, categoriaId: corpo.categoriaId as string }, ...a]);
      if (typeof corpo.transacaoId === "string") setUsados((u) => new Set(u).add(corpo.transacaoId as string));
      if (i + 1 >= itens.length) await onAtualizar();
      setI(i + 1);
    } catch (e) {
      aviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function fechar() {
    if (ocupado) return;
    if (mudou && i < itens.length) void onAtualizar(); // parou no meio: o que respondeu já entra
    onFechar();
  }

  if (!atual) return <Fim resultado={resultado} respondidas={itens.length} onFechar={onFechar} />;
  return (
    <Modal aberto onFechar={fechar} titulo="Me ajuda com esta?" largura={500}>
      <div className="mb-4">
        <p className="mb-1.5 text-[13px] text-suave">{itens.length === 1 ? "Só falta esta" : `${i + 1} de ${itens.length}`}</p>
        <BarraProgresso pct={i / itens.length} cor="#6515DD" altura={6} />
      </div>
      <Pergunta key={atual.id} linha={atual} contaId={contas.find((c) => c.id === atual.conta_id)?.destino ?? ""} regras={[...aprendidas, ...regras]} usados={usados} ocupado={ocupado} onResponder={(c) => responder(c, atual)} />
    </Modal>
  );
}

function Pergunta({ linha, contaId, regras, usados, ocupado, onResponder }: {
  linha: LinhaExtrato; contaId: string; regras: Regra[]; usados: Set<string>; ocupado: boolean; onResponder: (corpo: Record<string, unknown>) => void;
}) {
  const estado = useEstado();
  const m = linha.dados.mov;
  const entrada = ehReceita(m);
  const candidatos = useMemo(() => parecidos(estado, m, contaId, usados), [estado, m, contaId, usados]);
  const sug = useMemo(() => sugerir(estado, m, regras), [estado, m, regras]);
  const lista = useMemo(() => listaCategorias(estado, entrada), [estado, entrada]);
  const [outro, setOutro] = useState(candidatos.length === 0);
  const [nome, setNome] = useState(m.generico ? "" : sug.nome);
  const [cat, setCat] = useState(m.generico ? "" : (sug.categoriaId ?? ""));
  const [escolheu, setEscolheu] = useState(false); // escolheu a categoria na mão: digitar o nome não troca mais
  const quem = m.generico ? "O banco não mandou o nome" : m.contraparte || m.descricao;

  function mudarNome(v: string) {
    setNome(v);
    if (!escolheu) setCat(v.trim().length > 2 ? (categoriaParaNome(estado, v.trim(), entrada) ?? "") : "");
  }

  return (
    <div>
      <div className="rounded-2xl bg-fundo px-4 py-3.5">
        <p className="text-[13px] text-suave">{entrada ? "Entrou na conta" : "Saiu da conta"}</p>
        <p className={cx("font-titulo text-[26px] font-bold leading-tight", entrada ? "text-receita" : "text-despesa")}>{reais(Math.abs(m.valor))}</p>
        <p className="mt-1 break-words text-[15px] font-medium">{quem}</p>
        <p className="text-[13px] text-suave">{ROTULO_MEIO[linha.meio] ?? "Conta"} em {diaLongo(m.data)}</p>
      </div>

      {!outro ? (
        <div className="mt-5">
          <p className="text-[16px] font-bold">{candidatos.length === 1 ? "É este que já está no GL?" : "É algum destes que já estão no GL?"}</p>
          <div className="mt-3 flex flex-col gap-3">
            {candidatos.map((t) => (
              <Candidato key={t.id} t={t} m={m} ocupado={ocupado} onSim={() => onResponder({ transacaoId: t.id })} />
            ))}
          </div>
          <div className="mt-3 text-center"><Botao tipo="texto" desativado={ocupado} onClick={() => setOutro(true)}>{candidatos.length === 1 ? "Não, é outra coisa" : "Nenhum destes"}</Botao></div>
        </div>
      ) : (
        <form className="mt-5 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (nome.trim() && cat && !ocupado) onResponder({ nome: nome.trim(), categoriaId: cat }); }}>
          <label className="block text-[14px] font-bold">
            {entrada ? "De onde veio esse dinheiro?" : "O que foi esse gasto?"}
            <input value={nome} onChange={(e) => mudarNome(e.target.value)} maxLength={60} placeholder="Ex.: Padaria do centro" className="mt-1.5 h-11 w-full rounded-xl border border-linha bg-transparent px-4 text-[16px] font-normal outline-none focus:border-roxo" />
          </label>
          <label className="block text-[14px] font-bold">
            Em qual categoria?
            <select value={cat} onChange={(e) => { setCat(e.target.value); setEscolheu(true); }} className="mt-1.5 h-11 w-full rounded-xl border border-linha bg-superficie px-3 text-[16px] font-normal outline-none focus:border-roxo">
              <option value="">Escolha…</option>
              {lista.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <Botao type="submit" className="w-full" desativado={ocupado || !nome.trim() || !cat}>{ocupado ? "Salvando…" : "Lançar"}</Botao>
          <div className="flex flex-wrap justify-between gap-2">
            {candidatos.length > 0 ? <Botao tipo="texto" desativado={ocupado} onClick={() => setOutro(false)}>Voltar</Botao> : <Botao tipo="texto" cor="#757575" desativado={ocupado} onClick={() => onResponder({ ignorar: true })}>Não lançar</Botao>}
            <Botao tipo="texto" desativado={ocupado} onClick={() => onResponder({ naoSei: true })}>Não sei, ver depois</Botao>
          </div>
        </form>
      )}
    </div>
  );
}

function Candidato({ t, m, ocupado, onSim }: { t: Transacao; m: Mov; ocupado: boolean; onSim: () => void }) {
  const valor = Math.abs(m.valor);
  const linhas = [
    ...(t.valor !== valor ? [["Valor", reais(t.valor), reais(valor)]] : []),
    ...(t.data !== m.data ? [["Data", dataBR(t.data), dataBR(m.data)]] : []),
  ];
  return (
    <div className="rounded-2xl border border-linha p-4">
      <p className="break-words text-[15px] font-bold">{t.descricao}</p>
      {linhas.length > 0 && <p className="mt-1 text-[13px] text-suave">Vou corrigir no GL para ficar igual ao banco:</p>}
      {linhas.map(([r, antes, depois]) => (
        <p key={r} className="mt-1 flex flex-wrap items-center gap-2 text-[14.5px]">
          <span className="w-11 text-suave">{r}</span><span>{antes}</span><ArrowRight size={14} className="text-suave" aria-label="vira" /><b>{depois}</b>
        </p>
      ))}
      <Botao className="mt-3 w-full" desativado={ocupado} onClick={onSim}>{ocupado ? "Salvando…" : "Sim, é este"}</Botao>
    </div>
  );
}

function Fim({ resultado, respondidas, onFechar }: { resultado?: ResultadoBanco; respondidas: number; onFechar: () => void }) {
  const dif = resultado ? resultado.banco - resultado.app : null;
  const bate = dif === 0;
  return (
    <Modal aberto onFechar={onFechar} largura={460}>
      <div className="flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full text-white" style={{ background: dif && !bate ? "#B26A00" : "#2E7D32" }}>
          {dif && !bate ? <CircleAlert size={28} /> : <Check size={28} strokeWidth={2.6} />}
        </span>
        <h2 className="mt-3 text-[22px] font-bold">{bate ? "Tudo certo, os saldos batem!" : dif ? "Ainda tem diferença" : "Extrato importado"}</h2>
        <p className="mt-1 text-[14px] text-suave">{respondidas ? `${respondidas} ${respondidas === 1 ? "dúvida respondida" : "dúvidas respondidas"}.` : "O GL reconheceu tudo sozinho."}</p>
      </div>
      {resultado && (
        <div className="mt-5 rounded-2xl bg-fundo px-4 py-3 text-[15px]">
          <p className="mb-2 text-[13px] text-suave">Saldo em {dataBR(resultado.em)}</p>
          <p className="flex justify-between"><span>No banco</span><b>{reais(resultado.banco)}</b></p>
          <p className="mt-1.5 flex justify-between"><span>No GL</span><b>{reais(resultado.app)}</b></p>
          {!bate && <p className="mt-1.5 flex justify-between border-t border-linha pt-1.5 text-despesa"><span>Diferença</span><b>{reais(dif!)}</b></p>}
        </div>
      )}
      {!!dif && <p className="mt-3 text-[14px] text-suave">Feche e veja em Controle de caixa a parte &quot;Onde está a diferença&quot;.</p>}
      <Botao className="mt-5 w-full" onClick={onFechar}>{dif ? "Ver a diferença" : "Pronto"}</Botao>
    </Modal>
  );
}
