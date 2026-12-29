"use client";
// Modais da tela de Contas: reajustar saldo, contas arquivadas e gráfico de saldos.
import { useState } from "react";
import { ArchiveRestore, Landmark, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Conta, Estado, Transacao } from "@/lib/tipos";
import { hoje, novoId, reais } from "@/lib/formato";
import { saldoConta } from "@/lib/calculos";
import { useLoja } from "@/lib/store";
import { aviso, Botao, Confirmar, InputValor, Linha, Modal, Pilula, SelectLinha, Toggle } from "@/components/ui";
import { BolaInstituicao, DESPESA, RECEITA, ROXO, Rotulo } from "./pecas";

/** Informa o saldo real de hoje e lança a diferença como "Reajuste de saldo" (ignorada nos relatórios). */
export function ReajustarSaldo({ e, contaId, onFechar }: { e: Estado; contaId?: string; onFechar: () => void }) {
  const addTransacoes = useLoja((s) => s.addTransacoes);
  const contas = e.contas.filter((c) => !c.arquivada);
  const [id, setId] = useState(contaId ?? contas[0]?.id ?? "");
  const atual = id ? saldoConta(e, id, hoje(), false) : 0;
  const [valor, setValor] = useState(Math.abs(atual));
  const [negativo, setNegativo] = useState(atual < 0);
  const novo = negativo ? -valor : valor;
  const dif = novo - atual;

  function trocarConta(v: string) {
    setId(v);
    const s = saldoConta(e, v, hoje(), false);
    setValor(Math.abs(s));
    setNegativo(s < 0);
  }

  function salvar() {
    if (!id || dif === 0) return onFechar();
    const tipo = dif > 0 ? "receita" : "despesa";
    const cat =
      e.categorias.find((c) => c.tipo === tipo && !c.paiId && c.nome.toLowerCase() === "outros") ??
      e.categorias.find((c) => c.tipo === tipo && !c.arquivada);
    const t: Transacao = {
      id: novoId(),
      tipo,
      valor: Math.abs(dif),
      data: hoje(),
      descricao: "Reajuste de saldo",
      categoriaId: cat?.id,
      contaId: id,
      paga: true,
      tags: [],
      observacao: "",
      fixa: false,
      ignorar: true,
      favorita: false,
      anexos: [],
      criadaEm: new Date().toISOString(),
    };
    addTransacoes([t]);
    aviso("Saldo reajustado");
    onFechar();
  }

  return (
    <Modal aberto onFechar={onFechar} titulo="Reajustar saldo" largura={420}>
      {!contaId && (
        <Linha icone={<Landmark size={17} />}>
          <SelectLinha valor={id} onChange={trocarConta} opcoes={contas.map((c) => ({ id: c.id, rotulo: c.nome }))} placeholder="Conta" />
        </Linha>
      )}
      <p className="mt-2 text-[13px] text-suave">
        Saldo atual no app: <b className="text-texto">{reais(atual)}</b>
      </p>
      <Rotulo>Saldo real de hoje</Rotulo>
      <div className="border-b-[1.5px] pb-1" style={{ borderColor: ROXO }}>
        <InputValor valor={valor} onChange={setValor} cor={negativo ? DESPESA : ROXO} autoFocus />
      </div>
      <div className="mt-3 flex items-center justify-between text-[13px] text-suave">
        <span>Saldo negativo</span>
        <Toggle ligado={negativo} onChange={setNegativo} cor={DESPESA} />
      </div>
      <p className="mt-4 rounded-xl bg-cabecalho p-3 text-[12.5px]">
        {dif === 0 ? (
          "O saldo já está certo, nada a lançar."
        ) : (
          <>
            Vai lançar uma {dif > 0 ? "receita" : "despesa"} de{" "}
            <b style={{ color: dif > 0 ? RECEITA : DESPESA }}>{reais(Math.abs(dif))}</b> com a descrição “Reajuste de saldo”, já paga e
            ignorada nos relatórios.
          </>
        )}
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Botao tipo="texto" onClick={onFechar}>Cancelar</Botao>
        <Botao desativado={!id} onClick={salvar} className="min-w-[140px]">Reajustar</Botao>
      </div>
    </Modal>
  );
}

export function ContasArquivadas({ e, onFechar }: { e: Estado; onFechar: () => void }) {
  const salvarConta = useLoja((s) => s.salvarConta);
  const removerConta = useLoja((s) => s.removerConta);
  const [excluir, setExcluir] = useState<Conta | null>(null);
  const lista = e.contas.filter((c) => c.arquivada);
  return (
    <Modal aberto onFechar={onFechar} titulo="Contas arquivadas" largura={440}>
      {!lista.length && <p className="py-8 text-center text-[13px] text-suave">Nenhuma conta arquivada</p>}
      {lista.map((c) => (
        <div key={c.id} className="flex items-center gap-3 border-b border-linha py-3">
          <BolaInstituicao id={c.instituicao} size={26} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium">{c.nome}</p>
            <p className="text-[12px] text-suave">{reais(saldoConta(e, c.id, hoje(), false))}</p>
          </div>
          <button title="Desarquivar" className="rounded-full p-2 text-suave hover:bg-black/5" onClick={() => { salvarConta({ ...c, arquivada: false }); aviso("Conta desarquivada"); }}>
            <ArchiveRestore size={17} />
          </button>
          <button title="Excluir" className="rounded-full p-2 text-despesa hover:bg-black/5" onClick={() => setExcluir(c)}>
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <Confirmar
        aberto={!!excluir}
        titulo="Excluir conta"
        onFechar={() => setExcluir(null)}
        onConfirmar={() => { if (excluir) { removerConta(excluir.id); aviso("Conta excluída"); } }}
      >
        Excluir a conta <b>{excluir?.nome}</b>? Todas as transações dela também serão apagadas. Não dá pra desfazer.
      </Confirmar>
    </Modal>
  );
}

export function GraficoContas({ e, onFechar }: { e: Estado; onFechar: () => void }) {
  const dados = e.contas
    .filter((c) => !c.arquivada)
    .map((c) => ({ nome: c.nome, cor: c.cor, saldo: saldoConta(e, c.id, hoje(), false) / 100 }));
  return (
    <Modal aberto onFechar={onFechar} titulo="Saldo por conta" largura={620}>
      {!dados.length ? (
        <p className="py-8 text-center text-[13px] text-suave">Nenhuma conta</p>
      ) : (
        <>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dados} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eee" />
                <XAxis dataKey="nome" tick={{ fontSize: 11 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => reais(v * 100).replace(",00", "")} width={80} />
                <Tooltip formatter={(v) => reais(Number(v) * 100)} cursor={{ fill: "rgba(0,0,0,.04)" }} />
                <Bar dataKey="saldo" name="Saldo atual" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {dados.map((d, i) => (
                    <Cell key={i} fill={d.cor} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {dados.map((d, i) => (
              <Pilula key={i} cor={d.cor}>
                {d.nome}: <b style={{ color: d.saldo >= 0 ? RECEITA : DESPESA }}>{reais(Math.round(d.saldo * 100))}</b>
              </Pilula>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}
