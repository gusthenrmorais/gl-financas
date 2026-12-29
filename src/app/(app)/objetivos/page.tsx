"use client";
// Objetivos: metas de dinheiro guardado, com depósitos e retiradas.
import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, CheckCircle2, History, Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { Objetivo } from "@/lib/tipos";
import { useLoja } from "@/lib/store";
import { dataExtenso, porcentagem, reais } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import { aviso, Botao, Card, Confirmar, MenuAcoes, TituloPagina, Vazio } from "@/components/ui";
import { AbasLargas, BarraProgresso } from "@/components/gestao/comum";
import { ModalDetalheObjetivo, ModalMovimento, ModalObjetivo, resumoObjetivo } from "@/components/gestao/objetivos";

export default function Pagina() {
  const objetivos = useLoja((s) => s.objetivos);
  const salvarObjetivo = useLoja((s) => s.salvarObjetivo);
  const removerObjetivo = useLoja((s) => s.removerObjetivo);
  const movimentarObjetivo = useLoja((s) => s.movimentarObjetivo);

  const [aba, setAba] = useState<"andamento" | "concluidos">("andamento");
  const [form, setForm] = useState<{ editar?: Objetivo } | null>(null);
  const [mov, setMov] = useState<{ o: Objetivo; tipo: "deposito" | "retirada" } | null>(null);
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [apagar, setApagar] = useState<Objetivo | null>(null);

  const lista = objetivos
    .filter((o) => (aba === "concluidos" ? o.concluido : !o.concluido))
    .sort((a, b) => a.dataAlvo.localeCompare(b.dataAlvo));
  const objDetalhe = objetivos.find((o) => o.id === detalhe);

  return (
    <div>
      <TituloPagina>Objetivos</TituloPagina>
      <Card className="p-6">
        <div className="mb-6 flex flex-wrap items-center gap-4">
          <AbasLargas
            className="flex-1"
            ativa={aba}
            onChange={setAba}
            abas={[
              { id: "andamento", rotulo: "Em Andamento" },
              { id: "concluidos", rotulo: "Concluídos" },
            ]}
          />
          {objetivos.length > 0 && <Botao onClick={() => setForm({})}>Novo objetivo</Botao>}
        </div>

        {lista.length === 0 ? (
          aba === "andamento" ? (
            <Vazio
              titulo="Definindo objetivos você alcança seus sonhos mais rápido!"
              texto="Que tal criar um pra te ajudar?"
              acao={<Botao onClick={() => setForm({})}>Criar novo objetivo</Botao>}
            />
          ) : (
            <Vazio titulo="Nenhum objetivo concluído ainda." texto="Quando marcar um objetivo como concluído, ele aparece aqui." />
          )
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {lista.map((o) => {
              const r = resumoObjetivo(o);
              return (
                <div key={o.id} className="cursor-pointer rounded-[20px] border border-linha p-5 transition hover:sombra" onClick={() => setDetalhe(o.id)}>
                  <div className="flex items-start gap-3">
                    <BolaIcone icone={o.icone} cor={o.cor} size={42} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-bold">{o.nome}</div>
                      <div className="text-[12px] text-suave">{o.concluido ? "Concluído" : `Até ${dataExtenso(o.dataAlvo)}`}</div>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <MenuAcoes
                        itens={[
                          { rotulo: "Depositar", icone: <ArrowUpCircle size={15} />, onClick: () => setMov({ o, tipo: "deposito" }) },
                          { rotulo: "Retirar", icone: <ArrowDownCircle size={15} />, onClick: () => setMov({ o, tipo: "retirada" }) },
                          { rotulo: "Histórico", icone: <History size={15} />, onClick: () => setDetalhe(o.id) },
                          { rotulo: "Editar", icone: <Pencil size={15} />, onClick: () => setForm({ editar: o }) },
                          o.concluido
                            ? { rotulo: "Reabrir", icone: <RotateCcw size={15} />, onClick: () => salvarObjetivo({ ...o, concluido: false }) }
                            : {
                                rotulo: "Marcar como concluído",
                                icone: <CheckCircle2 size={15} />,
                                onClick: () => {
                                  salvarObjetivo({ ...o, concluido: true });
                                  aviso("Objetivo concluído!");
                                },
                              },
                          { rotulo: "Excluir", icone: <Trash2 size={15} />, perigo: true, onClick: () => setApagar(o) },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between text-[13px]">
                    <span>
                      <b className="font-titulo text-[17px]" style={{ color: o.cor }}>{reais(r.guardado)}</b>
                      <span className="text-suave"> de {reais(o.valorAlvo)}</span>
                    </span>
                    <span className="text-suave">{porcentagem(r.guardado, o.valorAlvo, 0)}</span>
                  </div>
                  <div className="my-2">
                    <BarraProgresso pct={r.pct} cor={o.cor} altura={10} />
                  </div>
                  <div className="text-[12px] text-suave">
                    {o.concluido || r.falta === 0
                      ? "Meta atingida"
                      : r.atrasado
                        ? <span className="text-despesa">Data alvo passou · faltam {reais(r.falta)}</span>
                        : <>Guarde <b className="text-texto">{reais(r.porMes)}</b> por mês pra chegar lá</>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {form && (
        <ModalObjetivo
          inicial={form.editar}
          onFechar={() => setForm(null)}
          onSalvar={(o) => {
            salvarObjetivo(o);
            setForm(null);
            aviso(form.editar ? "Objetivo atualizado" : "Objetivo criado");
          }}
        />
      )}
      {mov && (
        <ModalMovimento
          objetivo={mov.o}
          tipo={mov.tipo}
          onFechar={() => setMov(null)}
          onSalvar={(m) => {
            movimentarObjetivo(mov.o.id, m);
            setMov(null);
            aviso(mov.tipo === "deposito" ? "Depósito registrado" : "Retirada registrada");
          }}
        />
      )}
      {objDetalhe && <ModalDetalheObjetivo objetivo={objDetalhe} onFechar={() => setDetalhe(null)} />}
      <Confirmar
        aberto={!!apagar}
        titulo="Excluir objetivo"
        onFechar={() => setApagar(null)}
        onConfirmar={() => {
          if (apagar) removerObjetivo(apagar.id);
          aviso("Objetivo excluído");
        }}
      >
        Excluir o objetivo <b>{apagar?.nome}</b> e todo o histórico de depósitos? Isso não tem volta.
      </Confirmar>
    </div>
  );
}
