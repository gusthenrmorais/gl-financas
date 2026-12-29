"use client";
// Nova conta em 3 passos (instituição → forma → formulário) e edição (só o passo 3).
import { useState } from "react";
import { ChevronRight, FileText, Info, Landmark, Palette, Search } from "lucide-react";
import type { Conta, TipoConta } from "@/lib/tipos";
import { INSTITUICOES, TIPOS_CONTA } from "@/lib/inicial";
import { novoId } from "@/lib/formato";
import { useLoja } from "@/lib/store";
import { aviso, Botao, InputValor, Linha, Modal, Pilula, SelectLinha, Toggle } from "@/components/ui";
import { BolaInstituicao, Dica, instituicaoDe, ROXO, Rotulo, SeletorCor } from "./pecas";

type Passo = "instituicao" | "forma" | "form";

const CORES_CONTA = ["#8E24AA", "#6B8E23", "#FB8C00"];

function contaVazia(instituicao = "outra"): Conta {
  const i = instituicaoDe(instituicao);
  return {
    id: novoId(),
    nome: "",
    instituicao,
    tipo: instituicao === "carteira" ? "carteira" : "corrente",
    cor: i.cor.toUpperCase(),
    saldoInicial: 0,
    incluirNaSoma: true,
    arquivada: false,
    criadaEm: new Date().toISOString(),
  };
}

export function FormConta({ editar, onFechar }: { editar?: Conta; onFechar: () => void }) {
  const salvarConta = useLoja((s) => s.salvarConta);
  const [passo, setPasso] = useState<Passo>(editar ? "form" : "instituicao");
  const [trocando, setTrocando] = useState(false); // voltou ao passo 1 a partir do formulário
  const [busca, setBusca] = useState("");
  const [c, setC] = useState<Conta>(() => editar ?? contaVazia());

  function escolherInstituicao(id: string) {
    const i = instituicaoDe(id);
    setC((x) => ({
      ...x,
      instituicao: id,
      // troca a cor junto se a cor ainda era a da instituição anterior
      cor: x.cor.toUpperCase() === instituicaoDe(x.instituicao).cor.toUpperCase() || !trocando ? i.cor.toUpperCase() : x.cor,
      tipo: id === "carteira" ? "carteira" : x.tipo === "carteira" ? "corrente" : x.tipo,
    }));
    setBusca("");
    setPasso(trocando ? "form" : "forma");
    setTrocando(false);
  }

  function salvar(novaDepois: boolean) {
    salvarConta({ ...c, nome: c.nome.trim() });
    aviso(editar ? "Conta atualizada" : "Conta criada");
    if (novaDepois) {
      setC(contaVazia());
      setPasso("instituicao");
    } else onFechar();
  }

  if (passo === "instituicao") {
    const lista = INSTITUICOES.filter((i) => i.nome.toLowerCase().includes(busca.toLowerCase()));
    return (
      <Modal
        aberto
        onFechar={onFechar}
        largura={440}
        voltar={trocando ? () => { setTrocando(false); setPasso("form"); } : undefined}
        titulo={<span className="block text-[20px] leading-snug">Qual é a instituição financeira da conta que você quer adicionar?</span>}
      >
        <div className="mb-2 flex items-center gap-2 border-b-[1.5px] border-linha py-1.5">
          <Search size={16} className="text-suave" />
          <input autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome" className="flex-1 bg-transparent text-[13px] outline-none" />
        </div>
        <div className="max-h-[52vh] overflow-y-auto">
          {lista.map((i) => (
            <button key={i.id} type="button" onClick={() => escolherInstituicao(i.id)} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-black/5">
              <BolaInstituicao id={i.id} size={26} />
              <span className="text-[13px]">{i.nome}</span>
              <Dica texto={`Conta manual de ${i.nome}`} />
              <ChevronRight size={18} className="ml-auto" />
            </button>
          ))}
          {!lista.length && <p className="py-6 text-center text-[13px] text-suave">Nenhuma instituição com esse nome</p>}
        </div>
      </Modal>
    );
  }

  if (passo === "forma") {
    const i = instituicaoDe(c.instituicao);
    return (
      <Modal aberto onFechar={onFechar} largura={440} voltar={() => setPasso("instituicao")}>
        <div className="flex items-center gap-3 rounded bg-cabecalho px-3 py-2.5">
          <BolaInstituicao id={i.id} size={26} />
          <span className="text-[13px]">{i.nome}</span>
        </div>
        <h3 className="mb-3 mt-4 text-[20px] font-medium">De que forma você quer adicionar essa conta?</h3>
        <div className="flex w-full cursor-not-allowed items-center gap-3 border-b border-linha py-4 opacity-50">
          <div className="flex-1">
            <p className="flex items-center gap-2 text-[13px] font-medium">
              Automática <span className="rounded-full bg-cabecalho px-2 py-0.5 text-[10px] font-bold uppercase text-suave">em breve</span>
            </p>
            <p className="mt-1 text-[12.5px] text-suave">
              As receitas e despesas serão atualizadas automaticamente uma vez ao dia, cabendo a você somente categorizá-las.
            </p>
          </div>
          <ChevronRight size={18} />
        </div>
        <button type="button" onClick={() => setPasso("form")} className="flex w-full items-center gap-3 rounded-lg py-4 text-left hover:bg-black/5">
          <div className="flex-1">
            <p className="text-[13px] font-medium">Manual</p>
            <p className="mt-1 text-[12.5px] text-suave">
              As receitas, despesas e categorizações das transações terão que ser adicionadas manualmente.
            </p>
          </div>
          <ChevronRight size={18} />
        </button>
      </Modal>
    );
  }

  const inst = instituicaoDe(c.instituicao);
  const valido = c.nome.trim().length > 0;
  return (
    <Modal aberto onFechar={onFechar} titulo={editar ? "Editar conta" : "Nova conta"} largura={440}>
      {editar && <p className="text-[12px] text-suave">Saldo inicial</p>}
      <div className="border-b-[1.5px] pb-1" style={{ borderColor: ROXO }}>
        <InputValor valor={c.saldoInicial} onChange={(v) => setC({ ...c, saldoInicial: v })} cor={ROXO} autoFocus={!editar} />
      </div>
      <Rotulo>Instituição financeira</Rotulo>
      <button type="button" className="w-full text-left" onClick={() => { setTrocando(true); setPasso("instituicao"); }}>
        <Linha>
          <div className="flex items-center gap-3 text-[13px]">
            <BolaInstituicao id={inst.id} size={22} />
            <span className="flex-1">{inst.nome}</span>
            <ChevronRight size={16} />
          </div>
        </Linha>
      </button>
      <Linha icone={<FileText size={17} />}>
        <input
          value={c.nome}
          onChange={(e) => setC({ ...c, nome: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && valido && salvar(false)}
          placeholder="Descrição"
          className="w-full bg-transparent py-2 text-[13px] outline-none"
        />
      </Linha>
      <Linha icone={<Landmark size={17} />}>
        <SelectLinha<TipoConta>
          valor={c.tipo}
          onChange={(v) => setC({ ...c, tipo: v })}
          opcoes={TIPOS_CONTA.map((t) => ({ id: t.id, rotulo: t.nome }))}
          mostrar={
            <Pilula cor="#bdbdbd">
              <Landmark size={12} /> {TIPOS_CONTA.find((t) => t.id === c.tipo)?.nome}
            </Pilula>
          }
        />
      </Linha>
      <div className="mt-3 flex items-start gap-4">
        <Palette size={17} className="mt-0.5 shrink-0 text-suave" />
        <div className="flex-1">
          <p className="mb-2.5 text-[13px] text-suave">Cor da conta</p>
          <SeletorCor valor={c.cor} onChange={(cor) => setC({ ...c, cor })} sugeridas={[inst.cor, ...CORES_CONTA]} cor={ROXO} />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <Info size={17} className="shrink-0 text-suave" />
        <span className="flex-1 text-[13px] text-suave">Incluir na soma da tela inicial</span>
        <Toggle ligado={c.incluirNaSoma} onChange={(v) => setC({ ...c, incluirNaSoma: v })} cor={ROXO} />
      </div>
      <div className="mt-6 flex items-center justify-end gap-2">
        {!editar && (
          <Botao tipo="texto" desativado={!valido} onClick={() => salvar(true)}>
            Salvar e criar nova
          </Botao>
        )}
        <Botao desativado={!valido} onClick={() => salvar(false)} className="min-w-[150px]">
          Salvar
        </Botao>
      </div>
    </Modal>
  );
}
