"use client";
// Modais e cálculos dos Objetivos.
import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import type { Objetivo } from "@/lib/tipos";
import { valorObjetivo } from "@/lib/calculos";
import { dataBR, hoje, mesAtual, novoId, partes, reais, somarMeses } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import { Botao, InputValor, Modal } from "@/components/ui";
import { CampoTexto, SeletorCor, SeletorIcone } from "./comum";

/** Meses que faltam até a data alvo (contando o mês atual), no mínimo 1. */
export function mesesAte(dataAlvo: string): number {
  const a = partes(mesAtual() + "-01");
  const b = partes(dataAlvo);
  return Math.max(1, (b.ano - a.ano) * 12 + (b.mes - a.mes) + 1);
}

export function resumoObjetivo(o: Objetivo) {
  const guardado = valorObjetivo(o.movimentos);
  const falta = Math.max(0, o.valorAlvo - guardado);
  const pct = o.valorAlvo ? guardado / o.valorAlvo : 0;
  const atrasado = !o.concluido && falta > 0 && o.dataAlvo < hoje();
  const porMes = falta > 0 && !atrasado ? Math.ceil(falta / mesesAte(o.dataAlvo)) : 0;
  return { guardado, falta, pct, porMes, atrasado };
}

export function ModalObjetivo({ inicial, onFechar, onSalvar }: { inicial?: Objetivo; onFechar: () => void; onSalvar: (o: Objetivo) => void }) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [valorAlvo, setValorAlvo] = useState(inicial?.valorAlvo ?? 0);
  const [dataAlvo, setDataAlvo] = useState(inicial?.dataAlvo ?? `${somarMeses(mesAtual(), 12)}-01`);
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [cor, setCor] = useState(inicial?.cor ?? "#6515DD");
  const [icone, setIcone] = useState(inicial?.icone ?? "alvo");
  const [erro, setErro] = useState("");

  function salvar() {
    if (!nome.trim()) return setErro("Dê um nome ao objetivo");
    if (valorAlvo <= 0) return setErro("Informe quanto você quer juntar");
    if (!dataAlvo) return setErro("Escolha a data");
    onSalvar({
      id: inicial?.id ?? novoId(),
      nome: nome.trim(),
      valorAlvo,
      dataAlvo,
      descricao,
      cor,
      icone,
      concluido: inicial?.concluido ?? false,
      movimentos: inicial?.movimentos ?? [],
      criadoEm: inicial?.criadoEm ?? new Date().toISOString(),
    });
  }

  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo={inicial ? "Editar objetivo" : "Novo objetivo"}
      largura={520}
      rodape={
        <>
          <Botao tipo="texto" onClick={onFechar}>Cancelar</Botao>
          <Botao onClick={salvar}>Salvar</Botao>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-3">
        <BolaIcone icone={icone} cor={cor} size={44} />
        <div className="flex-1 border-b-[1.5px] border-linha">
          <span className="text-[11.5px] text-suave">Quanto você quer juntar?</span>
          <InputValor valor={valorAlvo} onChange={setValorAlvo} cor={cor} />
        </div>
      </div>
      <CampoTexto rotulo="Nome do objetivo" valor={nome} onChange={setNome} placeholder="Ex.: Viagem de férias" autoFocus={!inicial} />
      <CampoTexto rotulo="Data alvo" tipo="date" valor={dataAlvo} onChange={setDataAlvo} />
      <CampoTexto rotulo="Descrição (opcional)" valor={descricao} onChange={setDescricao} />
      <div className="mt-4">
        <p className="mb-2 text-[11.5px] text-suave">Cor</p>
        <SeletorCor valor={cor} onChange={setCor} />
      </div>
      <div className="mt-4">
        <p className="mb-2 text-[11.5px] text-suave">Ícone</p>
        <SeletorIcone valor={icone} onChange={setIcone} cor={cor} />
      </div>
      {erro && <p className="mt-3 text-[12px] text-despesa">{erro}</p>}
    </Modal>
  );
}

export function ModalMovimento({
  objetivo, tipo, onFechar, onSalvar,
}: {
  objetivo: Objetivo; tipo: "deposito" | "retirada"; onFechar: () => void; onSalvar: (m: { data: string; valor: number; observacao: string }) => void;
}) {
  const [valor, setValor] = useState(0);
  const [data, setData] = useState(hoje());
  const [obs, setObs] = useState("");
  const guardado = valorObjetivo(objetivo.movimentos);
  const cor = tipo === "deposito" ? "#4CAF50" : "#F44336";
  const invalido = valor <= 0 || (tipo === "retirada" && valor > guardado);

  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo={tipo === "deposito" ? "Depositar no objetivo" : "Retirar do objetivo"}
      largura={420}
      rodape={
        <>
          <Botao tipo="texto" onClick={onFechar}>Cancelar</Botao>
          <Botao cor={cor} desativado={invalido} onClick={() => onSalvar({ data, valor: tipo === "deposito" ? valor : -valor, observacao: obs })}>
            {tipo === "deposito" ? "Depositar" : "Retirar"}
          </Botao>
        </>
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <BolaIcone icone={objetivo.icone} cor={objetivo.cor} size={34} />
        <div>
          <div className="text-[14.5px] font-medium">{objetivo.nome}</div>
          <div className="text-[12px] text-suave">Guardado: {reais(guardado)}</div>
        </div>
      </div>
      <div className="border-b-[1.5px] border-linha">
        <InputValor autoFocus valor={valor} onChange={setValor} cor={cor} />
      </div>
      {tipo === "retirada" && valor > guardado && <p className="mt-1 text-[11.5px] text-despesa">Não dá pra retirar mais do que está guardado.</p>}
      <CampoTexto rotulo="Data" tipo="date" valor={data} onChange={setData} />
      <CampoTexto rotulo="Observação" valor={obs} onChange={setObs} />
    </Modal>
  );
}

export function ModalDetalheObjetivo({ objetivo, onFechar }: { objetivo: Objetivo; onFechar: () => void }) {
  const r = resumoObjetivo(objetivo);
  const movimentos = [...objetivo.movimentos].sort((a, b) => b.data.localeCompare(a.data));
  return (
    <Modal aberto onFechar={onFechar} titulo={objetivo.nome} largura={480}>
      {objetivo.descricao && <p className="mb-3 text-[13px] text-suave">{objetivo.descricao}</p>}
      <div className="mb-4 grid grid-cols-3 gap-3 text-center text-[12px]">
        <div className="rounded-xl bg-cabecalho p-3">
          <div className="text-suave">Guardado</div>
          <div className="font-titulo text-[15px] font-bold text-receita">{reais(r.guardado)}</div>
        </div>
        <div className="rounded-xl bg-cabecalho p-3">
          <div className="text-suave">Falta</div>
          <div className="font-titulo text-[15px] font-bold">{reais(r.falta)}</div>
        </div>
        <div className="rounded-xl bg-cabecalho p-3">
          <div className="text-suave">Data alvo</div>
          <div className="font-titulo text-[15px] font-bold">{dataBR(objetivo.dataAlvo)}</div>
        </div>
      </div>
      <h3 className="mb-2 text-[14px] font-bold">Histórico</h3>
      {movimentos.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-suave">Nenhum depósito ainda.</p>
      ) : (
        <div className="max-h-[45vh] divide-y divide-linha overflow-y-auto">
          {movimentos.map((m) => (
            <div key={m.id} className="flex items-center gap-3 py-2.5 text-[13px]">
              {m.valor >= 0 ? <ArrowUpCircle size={18} className="text-receita" /> : <ArrowDownCircle size={18} className="text-despesa" />}
              <div className="min-w-0 flex-1">
                <div>{m.valor >= 0 ? "Depósito" : "Retirada"}</div>
                <div className="truncate text-[11.5px] text-suave">
                  {dataBR(m.data)}
                  {m.observacao && ` · ${m.observacao}`}
                </div>
              </div>
              <span style={{ color: m.valor >= 0 ? "#4CAF50" : "#F44336" }}>{reais(m.valor)}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
