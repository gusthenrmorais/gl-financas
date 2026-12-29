"use client";
// Planejamento mensal: limite de gasto por categoria de despesa × o que já foi gasto no mês.
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, HelpCircle, MoreVertical, Pencil, PiggyBank, Scale, Trash2 } from "lucide-react";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { transacoesDoMes } from "@/lib/calculos";
import { IMPREVISTOS, orcamentoDoMes, totalGasto } from "@/lib/limites";
import { nomeMes, partes, porcentagem, reais, somarMeses } from "@/lib/formato";
import { BolaIcone } from "@/lib/icones";
import {
  aviso, Botao, Card, CardLateral, Confirmar, InputValor, MenuAcoes, Modal, SeletorMes, SeletorPilula, Vazio,
} from "@/components/ui";
import { BarraProgresso, Busca, corDoUso } from "@/components/gestao/comum";

export default function Pagina() {
  const estado = useEstado();
  const mesGlobal = useLoja((s) => s.mes);
  const salvarOrcamentos = useLoja((s) => s.salvarOrcamentos);
  const copiarOrcamento = useLoja((s) => s.copiarOrcamento);
  const removerOrcamento = useLoja((s) => s.removerOrcamento);

  const [mes, setMes] = useState(mesGlobal);
  const [busca, setBusca] = useState("");
  const [definir, setDefinir] = useState(false);
  const [editar, setEditar] = useState<string | null>(null); // categoriaId
  const [excluir, setExcluir] = useState(false);
  const [ajuda, setAjuda] = useState(false);

  const itens = useMemo(() => orcamentoDoMes(estado, mes), [estado, mes]);
  // reembolso só passa pela conta: não é renda da casa
  const receitas = useMemo(
    () =>
      transacoesDoMes(estado, mes)
        .filter((t) => t.tipo === "receita" && estado.categorias.find((c) => c.id === t.categoriaId)?.nome !== "Reembolso")
        .reduce((s, t) => s + t.valor, 0),
    [estado, mes],
  );
  const planejado = itens.reduce((s, i) => s + i.valor, 0);
  const gastoTotal = useMemo(() => totalGasto(estado, mes), [estado, mes]);
  const balanco = receitas - planejado;
  const economia = receitas > 0 ? (receitas - planejado) / receitas : 0;
  const filtrados = itens.filter((i) => i.nome.toLowerCase().includes(busca.trim().toLowerCase()));

  const anterior = somarMeses(mes, -1);
  const temAnterior = estado.orcamentos.some((o) => o.mes === anterior);

  function copiarAnterior() {
    if (!temAnterior) {
      aviso(`Não há planejamento em ${nomeMes(anterior, false)} pra copiar`);
      return;
    }
    copiarOrcamento(anterior, mes);
    aviso("Planejamento copiado do mês anterior");
  }

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <div className="min-w-0 flex-1">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="relative flex items-center gap-3">
            <SeletorPilula rotulo="Planejamento Mensal" opcoes={[{ id: "mensal", rotulo: "Planejamento Mensal" }]} onEscolher={() => {}} />
            <button
              aria-label="O que é o planejamento"
              onMouseEnter={() => setAjuda(true)}
              onMouseLeave={() => setAjuda(false)}
              onClick={() => setAjuda((a) => !a)}
              className="text-roxo"
            >
              <HelpCircle size={20} />
            </button>
            {ajuda && (
              <div className="absolute left-0 top-12 z-30 w-[320px] rounded-xl bg-[#333] p-3 text-[12px] text-white sombra-2">
                Defina quanto você pretende gastar em cada categoria de despesa no mês. A barra mostra quanto do limite
                já foi usado. A compra no cartão conta no mês em que foi feita, e a parcela no mês da sua fatura. Gasto
                com a tag Reembolso não entra. Imprevistos cobrem o que passa dos outros limites.
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Busca valor={busca} onChange={setBusca} placeholder="Buscar categoria" />
            <MenuAcoes
              botao={
                <span className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-superficie sombra hover:brightness-95">
                  <MoreVertical size={17} />
                </span>
              }
              itens={[
                { rotulo: "Copiar do mês anterior", icone: <Copy size={15} />, onClick: copiarAnterior },
                {
                  rotulo: "Excluir planejamento do mês",
                  icone: <Trash2 size={15} />,
                  perigo: true,
                  onClick: () => (itens.length ? setExcluir(true) : aviso("Não há planejamento neste mês")),
                },
              ]}
            />
          </div>
        </div>

        <div className="mb-5">
          <SeletorMes mes={mes} onChange={setMes} />
        </div>

        <Card className="p-6">
          {itens.length === 0 ? (
            <Vazio
              titulo="Nenhum orçamento definido para este mês."
              acao={
                <>
                  <Botao onClick={() => setDefinir(true)}>Definir novo planejamento</Botao>
                  <Botao tipo="texto" onClick={copiarAnterior}>Copiar planejamento do mês anterior</Botao>
                </>
              }
            />
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold">Planejamento de {nomeMes(mes, false)} {partes(mes + "-01").ano}</h2>
                  <p className="text-[13px] text-suave">
                    {reais(gastoTotal)} gastos de {reais(planejado)} planejados ({porcentagem(gastoTotal, planejado, 0)})
                  </p>
                </div>
                <Botao tipo="contorno" onClick={() => setDefinir(true)}>
                  Editar planejamento
                </Botao>
              </div>
              <div className="mb-5">
                <BarraProgresso pct={planejado ? gastoTotal / planejado : 0} cor={corDoUso(planejado ? gastoTotal / planejado : 0)} altura={10} />
              </div>
              <div className="divide-y divide-linha">
                {filtrados.map((i) => {
                  const pct = i.valor ? i.gasto / i.valor : 0;
                  const resta = i.valor - i.gasto;
                  return (
                    <div key={i.id} className="flex items-center gap-4 py-4">
                      <BolaIcone icone={i.icone} cor={i.cor} size={38} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="truncate text-[14.5px] font-medium">{i.nome}</span>
                          <span className="text-[13px] text-suave">
                            <b className="text-texto">{reais(i.gasto)}</b> de {reais(i.valor)}
                          </span>
                        </div>
                        <div className="my-1.5">
                          <BarraProgresso pct={pct} cor={corDoUso(pct)} />
                        </div>
                        <div className="flex justify-between text-[12px]">
                          <span style={{ color: resta >= 0 ? "#4CAF50" : "#F44336" }}>
                            {resta >= 0 ? `Restam ${reais(resta)}` : `Excedeu ${reais(-resta)}`}
                          </span>
                          <span className="text-suave">{porcentagem(i.gasto, i.valor, 0)}</span>
                        </div>
                      </div>
                      <button aria-label="Editar limite" onClick={() => setEditar(i.categoriaId)} className="rounded-full p-2 text-suave hover:bg-black/5">
                        <Pencil size={15} />
                      </button>
                    </div>
                  );
                })}
                {filtrados.length === 0 && <p className="py-6 text-center text-[13px] text-suave">Nenhuma categoria encontrada.</p>}
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="flex w-full flex-col gap-4 lg:w-[300px] lg:pt-[112px]">
        <CardLateral titulo="Receitas do mês" valor={receitas} cor="#4CAF50" icone={<ArrowUp size={20} />} />
        <CardLateral titulo="Gastos planejados" valor={planejado} cor="#F44336" icone={<ArrowDown size={20} />} />
        <CardLateral titulo="Balanço planejado" valor={balanco} cor="#6515DD" icone={<Scale size={20} />} />
        <CardLateral titulo="Economia planejada" texto={(economia * 100).toFixed(2) + "%"} cor="#1B5E20" icone={<PiggyBank size={20} />} />
      </div>

      {definir && (
        <ModalDefinir
          mes={mes}
          inicial={Object.fromEntries(itens.map((i) => [i.categoriaId, i.valor]))}
          onFechar={() => setDefinir(false)}
          onSalvar={(valores) => {
            salvarOrcamentos(mes, Object.entries(valores).map(([categoriaId, valor]) => ({ categoriaId, valor })));
            setDefinir(false);
            aviso("Planejamento salvo");
          }}
        />
      )}

      {editar && (
        <ModalLimite
          item={itens.find((i) => i.categoriaId === editar)!}
          onFechar={() => setEditar(null)}
          onSalvar={(valor) => {
            salvarOrcamentos(
              mes,
              itens.map((i) => ({ categoriaId: i.categoriaId, valor: i.categoriaId === editar ? valor : i.valor })),
            );
            setEditar(null);
            aviso("Limite atualizado");
          }}
          onRemover={() => {
            const o = itens.find((i) => i.categoriaId === editar);
            if (o) removerOrcamento(o.id);
            setEditar(null);
          }}
        />
      )}

      <Confirmar
        aberto={excluir}
        titulo="Excluir planejamento"
        onFechar={() => setExcluir(false)}
        onConfirmar={() => {
          salvarOrcamentos(mes, []);
          aviso("Planejamento do mês excluído");
        }}
      >
        Excluir todos os limites de {nomeMes(mes, false)} {partes(mes + "-01").ano}? As transações não são apagadas.
      </Confirmar>
    </div>
  );
}

function ModalDefinir({
  mes, inicial, onFechar, onSalvar,
}: {
  mes: string; inicial: Record<string, number>; onFechar: () => void; onSalvar: (v: Record<string, number>) => void;
}) {
  const categorias = useLoja((s) => s.categorias);
  const juntas = new Set(useLoja((s) => s.orcamentos).filter((o) => o.mes === mes).flatMap((o) => o.junto ?? []));
  const nomes = new Map(useLoja((s) => s.orcamentos).filter((o) => o.mes === mes && o.nome).map((o) => [o.categoriaId, o.nome!]));
  const [valores, setValores] = useState<Record<string, number>>(inicial);
  const lista = [
    ...categorias
      .filter((c) => c.tipo === "despesa" && !c.paiId && !juntas.has(c.id) && (!c.arquivada || inicial[c.id]))
      .map((c) => ({ id: c.id, nome: nomes.get(c.id) ?? c.nome, cor: c.cor, icone: c.icone }))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
    { id: IMPREVISTOS, nome: "Imprevistos", cor: "#FB8C00", icone: "outros" },
  ];
  const total = Object.values(valores).reduce((s, v) => s + v, 0);

  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo={`Planejamento de ${nomeMes(mes, false)}`}
      largura={520}
      rodape={
        <>
          <Botao tipo="texto" onClick={onFechar}>Cancelar</Botao>
          <Botao onClick={() => onSalvar(valores)}>Salvar</Botao>
        </>
      }
    >
      <p className="mb-3 text-[13px] text-suave">Quanto você pretende gastar em cada categoria? Deixe R$ 0,00 nas que não quer planejar.</p>
      <div className="max-h-[55vh] divide-y divide-linha overflow-y-auto pr-1">
        {lista.map((c) => (
          <div key={c.id} className="flex items-center gap-3 py-2">
            <BolaIcone icone={c.icone} cor={c.cor} size={30} />
            <span className="min-w-0 flex-1 truncate text-[14px]">{c.nome}</span>
            <div className="w-[140px] border-b-[1.5px] border-linha text-right">
              <InputValor
                grande={false}
                cor={valores[c.id] ? "#F44336" : "#9e9e9e"}
                valor={valores[c.id] ?? 0}
                onChange={(v) => setValores((x) => ({ ...x, [c.id]: v }))}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-linha pt-3">
        <span className="text-[14px] font-medium">Total planejado</span>
        <span className="font-titulo text-[18px] font-bold text-despesa">{reais(total)}</span>
      </div>
    </Modal>
  );
}

function ModalLimite({
  item, onFechar, onSalvar, onRemover,
}: {
  item: { nome: string; icone: string; cor: string; valor: number; gasto: number }; onFechar: () => void; onSalvar: (v: number) => void; onRemover: () => void;
}) {
  const [valor, setValor] = useState(item.valor);
  return (
    <Modal
      aberto
      onFechar={onFechar}
      titulo="Editar limite"
      largura={400}
      rodape={
        <>
          <Botao tipo="texto" cor="#F44336" onClick={onRemover}>Remover</Botao>
          <Botao onClick={() => onSalvar(valor)}>Salvar</Botao>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-3">
        <BolaIcone icone={item.icone} cor={item.cor} size={36} />
        <div>
          <div className="text-[15px] font-medium">{item.nome}</div>
          <div className="text-[12px] text-suave">Gasto no mês: {reais(item.gasto)}</div>
        </div>
      </div>
      <div className="border-b-[1.5px] border-linha">
        <InputValor autoFocus valor={valor} onChange={setValor} cor="#F44336" />
      </div>
    </Modal>
  );
}
