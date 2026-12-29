"use client";
// Formulário de Despesa / Receita / Despesa cartão / Transferência (criar e editar).
import { useMemo, useState } from "react";
import {
  Calculator, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, CreditCard, FileText, Heart, Info, Landmark,
  Paperclip, Pencil, Pin, Repeat, Receipt, Tag as TagIcon, Bookmark, X,
} from "lucide-react";
import { useLoja, type Escopo } from "@/lib/store";
import { CORES_TIPO, useEstado, useUI } from "@/lib/ui-estado";
import { datasFatura, faturaDaCompra } from "@/lib/calculos";
import { gerarLancamentos, type Rascunho } from "@/lib/lancamentos";
import { PERIODOS, type Periodo } from "@/lib/inicial";
import { dataCurta, hoje, ontem, somarMeses } from "@/lib/formato";
import { BolaIcone, Icone } from "@/lib/icones";
import { ACEITA_ANEXO } from "@/lib/anexo-tipos";
import { enviarAnexo, EtiquetaAnexo } from "./Anexos";
import type { Estado, TipoTransacao, Transacao } from "@/lib/tipos";
import { aviso, Botao, Chip, InputValor, Linha, Modal, Pilula, SelectLinha, Toggle } from "./ui";

const TITULOS: Record<TipoTransacao, [string, string]> = {
  despesa: ["Nova Despesa", "Editar Despesa"],
  receita: ["Nova Receita", "Editar Receita"],
  cartao: ["Nova despesa cartão de crédito", "Editar despesa cartão de crédito"],
  transferencia: ["Nova transferência", "Editar transferência"],
};

function vazio(tipo: TipoTransacao, e: Estado, padrao?: Partial<Transacao>): Rascunho {
  const catPadrao = e.categorias.find((c) => !c.arquivada && c.tipo === (tipo === "receita" ? "receita" : "despesa"));
  // sugere a conta do lançamento mais recente (a que a casa mais usa), senão a primeira
  const ativas = new Set(e.contas.filter((c) => !c.arquivada).map((c) => c.id));
  let recente: Transacao | undefined;
  for (const t of e.transacoes) if (t.contaId && ativas.has(t.contaId) && t.tipo !== "transferencia" && (!recente || t.data > recente.data)) recente = t;
  const conta = e.contas.find((c) => c.id === recente?.contaId) ?? e.contas.find((c) => !c.arquivada);
  const cartao = e.cartoes.find((c) => !c.arquivado);
  const data = hoje();
  return {
    tipo,
    valor: 0,
    data,
    descricao: "",
    categoriaId: tipo === "transferencia" ? undefined : catPadrao?.id,
    contaId: tipo === "cartao" || tipo === "transferencia" ? undefined : conta?.id,
    contaDestinoId: undefined,
    cartaoId: tipo === "cartao" ? cartao?.id : undefined,
    fatura: tipo === "cartao" && cartao ? faturaDaCompra(cartao, data) : undefined,
    paga: true,
    tags: [],
    observacao: "",
    fixa: false,
    ignorar: false,
    favorita: false,
    anexos: [],
    ...padrao,
  };
}

export function FormTransacaoHost() {
  const pedido = useUI((s) => s.form);
  const fechar = useUI((s) => s.fecharForm);
  if (!pedido) return null;
  return <FormTransacao key={pedido.editar?.id ?? pedido.tipo + JSON.stringify(pedido.padrao ?? {})} tipo={pedido.tipo} editar={pedido.editar} padrao={pedido.padrao} onFechar={fechar} />;
}

function FormTransacao({ tipo, editar, padrao, onFechar }: { tipo: TipoTransacao; editar?: Transacao; padrao?: Partial<Transacao>; onFechar: () => void }) {
  const e = useEstado();
  const addTransacoes = useLoja((s) => s.addTransacoes);
  const editarTransacao = useLoja((s) => s.editarTransacao);
  const cor = CORES_TIPO[tipo];
  const [r, setR] = useState<Rascunho>(() => (editar ? { ...editar } : vazio(tipo, e, padrao)));
  const [mais, setMais] = useState(!!editar && (editar.tags.length > 0 || !!editar.observacao));
  const [modoData, setModoData] = useState<"hoje" | "ontem" | "outros">(() => (r.data === hoje() ? "hoje" : r.data === ontem() ? "ontem" : "outros"));
  const [repetir, setRepetir] = useState(false);
  const [vezes, setVezes] = useState(2);
  const [periodo, setPeriodo] = useState<Periodo>("mensal");
  const [escopo, setEscopo] = useState<Escopo>("esta");
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // ao trocar data/cartão, recalcula a fatura sugerida (só em lançamento novo)
  const set = (p: Partial<Rascunho>) =>
    setR((x) => {
      const n = { ...x, ...p };
      const c = e.cartoes.find((k) => k.id === n.cartaoId);
      if (tipo === "cartao" && c && !editar && ("data" in p || "cartaoId" in p) && !("fatura" in p)) n.fatura = faturaDaCompra(c, n.data);
      return n;
    });

  const cartao = e.cartoes.find((c) => c.id === r.cartaoId);

  const tipoCat = tipo === "receita" ? "receita" : "despesa";
  const opcoesCategoria = useMemo(() => {
    const cats = e.categorias.filter((c) => c.tipo === tipoCat && !c.arquivada);
    return cats
      .filter((c) => !c.paiId)
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .flatMap((p) => [
        { id: p.id, rotulo: p.nome },
        ...cats.filter((s) => s.paiId === p.id).map((s) => ({ id: s.id, rotulo: `   ↳ ${s.nome}` })),
      ]);
  }, [e.categorias, tipoCat]);
  const categoria = e.categorias.find((c) => c.id === r.categoriaId);
  const contas = e.contas.filter((c) => !c.arquivada);
  const opcoesConta = contas.map((c) => ({ id: c.id, rotulo: c.nome }));
  const descricoes = useMemo(
    () => [...new Set(e.transacoes.filter((t) => t.tipo === tipo).map((t) => t.descricao).filter(Boolean))].slice(-200),
    [e.transacoes, tipo],
  );

  const opcoesFatura = useMemo(() => {
    if (!cartao) return [];
    const base = faturaDaCompra(cartao, r.data);
    return Array.from({ length: 10 }, (_, i) => somarMeses(base, i - 3)).map((f) => ({
      id: f,
      rotulo: dataCurta(datasFatura(cartao, f).vencimento),
    }));
  }, [cartao, r.data]);

  const erros = {
    valor: r.valor <= 0 ? "Deve ter um valor diferente de 0" : undefined,
    conta: (tipo === "despesa" || tipo === "receita") && !r.contaId ? "Escolha uma conta" : undefined,
    cartao: tipo === "cartao" && !r.cartaoId ? "Cadastre/escolha um cartão" : undefined,
    origem: tipo === "transferencia" && !r.contaId ? "Escolha a conta de origem" : undefined,
    destino:
      tipo === "transferencia" && (!r.contaDestinoId || r.contaDestinoId === r.contaId) ? "Escolha uma conta de destino diferente" : undefined,
  };
  const valido = !Object.values(erros).some(Boolean);

  async function anexar(f: File | undefined) {
    if (!f) return;
    setEnviando(true);
    try {
      const a = await enviarAnexo(f);
      setR((x) => ({ ...x, anexos: [...x.anexos, a] }));
    } catch (e) {
      aviso((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  function salvar(novo: boolean) {
    setTentou(true);
    if (!valido || enviando) return;
    const rascunho: Rascunho = { ...r, paga: tipo === "cartao" ? true : r.paga };
    if (editar) {
      editarTransacao(editar.id, rascunho, escopo);
      aviso(`${tipo === "receita" ? "Receita" : tipo === "transferencia" ? "Transferência" : "Despesa"} atualizada com sucesso.`);
      onFechar();
      return;
    }
    const ts = gerarLancamentos(rascunho, {
      repetir: repetir && !r.fixa && tipo !== "cartao" ? { vezes, periodo } : undefined,
      parcelas: repetir && !r.fixa && tipo === "cartao" ? vezes : undefined,
      cartao,
    });
    addTransacoes(ts);
    aviso(`${tipo === "receita" ? "Receita" : tipo === "transferencia" ? "Transferência" : "Despesa"} criada com sucesso.`);
    if (novo) {
      setR(vazio(tipo, e, { contaId: r.contaId, cartaoId: r.cartaoId, categoriaId: r.categoriaId, data: r.data }));
      setTentou(false);
      setRepetir(false);
    } else onFechar();
  }

  const titulo = TITULOS[tipo][editar ? 1 : 0];
  const ehTransf = tipo === "transferencia";
  const rotuloPaga = tipo === "receita" ? (r.paga ? "Foi recebida" : "Não foi recebida") : r.paga ? "Foi paga" : "Não foi paga";

  const colunaPrincipal = (
    <div>
      <Linha icone={<Calculator size={18} />} cor={cor} erro={tentou ? erros.valor : undefined}>
        <div className="flex items-center">
          <InputValor valor={r.valor} onChange={(v) => set({ valor: v })} cor={cor} autoFocus={!editar} />
          <span className="flex items-center gap-1 text-[12px] text-suave">BRL</span>
        </div>
      </Linha>

      {(tipo === "despesa" || tipo === "receita") && (
        <Linha icone={<CheckCircle2 size={18} />}>
          <div className="flex items-center justify-between text-[13px] text-suave">
            {rotuloPaga}
            <Toggle ligado={r.paga} onChange={(v) => set({ paga: v })} cor={cor} />
          </div>
        </Linha>
      )}

      <Linha icone={<CalendarDays size={18} />}>
        <div className="flex flex-wrap items-center gap-2 py-1.5">
          <Chip cor={cor} ativo={modoData === "hoje"} onClick={() => { setModoData("hoje"); set({ data: hoje() }); }}>Hoje</Chip>
          <Chip cor={cor} ativo={modoData === "ontem"} onClick={() => { setModoData("ontem"); set({ data: ontem() }); }}>Ontem</Chip>
          <Chip cor={cor} ativo={modoData === "outros"} onClick={() => setModoData("outros")}>Outros...</Chip>
          {modoData === "outros" && (
            <input type="date" value={r.data} onChange={(ev) => ev.target.value && set({ data: ev.target.value })} className="rounded border px-2 py-0.5 text-[12px]" />
          )}
        </div>
      </Linha>

      {!ehTransf && (
        <Linha icone={<FileText size={18} />}>
          <div className="flex items-center">
            <input
              list="descricoes-gl"
              value={r.descricao}
              onChange={(ev) => set({ descricao: ev.target.value })}
              placeholder="Descrição"
              className="w-full bg-transparent py-2 text-[13px] outline-none"
            />
            <datalist id="descricoes-gl">{descricoes.map((d) => <option key={d} value={d} />)}</datalist>
            <button type="button" title="Favoritar" onClick={() => set({ favorita: !r.favorita })} className="text-suave">
              <Heart size={18} fill={r.favorita ? cor : "none"} color={r.favorita ? cor : undefined} />
            </button>
          </div>
        </Linha>
      )}

      {!ehTransf && (
        <Linha icone={<Bookmark size={18} />}>
          <SelectLinha
            valor={r.categoriaId}
            onChange={(v) => set({ categoriaId: v })}
            opcoes={opcoesCategoria}
            placeholder="Categoria"
            mostrar={
              categoria && (
                <Pilula cor={categoria.cor}>
                  <Icone nome={categoria.icone} size={13} color={categoria.cor} /> {categoria.nome}
                </Pilula>
              )
            }
          />
        </Linha>
      )}

      {(tipo === "despesa" || tipo === "receita") && (
        <Linha icone={<Landmark size={18} />} erro={tentou ? erros.conta : undefined}>
          <SelectLinha
            valor={r.contaId}
            onChange={(v) => set({ contaId: v })}
            opcoes={opcoesConta}
            placeholder="Conta"
            mostrar={<ContaPilula e={e} id={r.contaId} />}
          />
        </Linha>
      )}

      {ehTransf && (
        <>
          <Linha icone={<Landmark size={18} />} erro={tentou ? erros.origem : undefined}>
            <SelectLinha valor={r.contaId} onChange={(v) => set({ contaId: v })} opcoes={opcoesConta} placeholder="Conta de origem" mostrar={<ContaPilula e={e} id={r.contaId} />} />
          </Linha>
          <Linha icone={<Landmark size={18} />} erro={tentou ? erros.destino : undefined}>
            <SelectLinha valor={r.contaDestinoId} onChange={(v) => set({ contaDestinoId: v })} opcoes={opcoesConta} placeholder="Conta de destino" mostrar={<ContaPilula e={e} id={r.contaDestinoId} />} />
          </Linha>
        </>
      )}

      {tipo === "cartao" && (
        <>
          <Linha icone={<CreditCard size={18} />} erro={tentou ? erros.cartao : undefined}>
            <SelectLinha
              valor={r.cartaoId}
              onChange={(v) => set({ cartaoId: v })}
              opcoes={e.cartoes.filter((c) => !c.arquivado).map((c) => ({ id: c.id, rotulo: c.nome }))}
              placeholder="Cartão de crédito"
              mostrar={cartao && <Pilula cor="#bdbdbd"><CreditCard size={13} color={cartao.cor} /> {cartao.nome}</Pilula>}
            />
          </Linha>
          <Linha icone={<Receipt size={18} />}>
            <SelectLinha
              valor={r.fatura}
              onChange={(v) => set({ fatura: v })}
              opcoes={opcoesFatura}
              placeholder="Fatura"
              mostrar={r.fatura && cartao && <Pilula cor="#bdbdbd">{dataCurta(datasFatura(cartao, r.fatura).vencimento)}</Pilula>}
            />
          </Linha>
        </>
      )}

      {!ehTransf && (
        <Linha icone={<Paperclip size={18} />}>
          <div className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
            <label className={`cursor-pointer text-suave hover:text-texto ${enviando ? "pointer-events-none" : ""}`}>
              {enviando ? "Enviando..." : r.anexos.length ? "Anexar outro" : "Anexar boleto ou recibo"}
              <input type="file" accept={ACEITA_ANEXO} className="hidden" onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; void anexar(f); }} />
            </label>
            {r.anexos.map((a, i) => (
              <EtiquetaAnexo key={i} a={a} onRemover={() => set({ anexos: r.anexos.filter((_, j) => j !== i) })} />
            ))}
          </div>
        </Linha>
      )}

      {!ehTransf && (
        <Linha icone={<Info size={18} />}>
          <div className="flex items-center justify-between text-[13px] text-suave">
            Ignorar transação
            <Toggle ligado={r.ignorar} onChange={(v) => set({ ignorar: v })} cor={cor} />
          </div>
        </Linha>
      )}

      <button type="button" onClick={() => setMais(!mais)} className="ml-auto mt-4 flex items-center gap-2 font-titulo text-[16px] font-medium">
        {mais ? "Menos detalhes" : "Mais detalhes"} {mais ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
      </button>
    </div>
  );

  const colunaDetalhes = mais && (
    <div>
      {ehTransf && (
        <Linha icone={<FileText size={18} />}>
          <input value={r.descricao} onChange={(ev) => set({ descricao: ev.target.value })} placeholder="Descrição" className="w-full bg-transparent py-2 text-[13px] outline-none" />
        </Linha>
      )}
      {!ehTransf && (
        <Linha icone={<TagIcon size={18} />}>
          <SeletorTags e={e} valor={r.tags} onChange={(tags) => set({ tags })} />
        </Linha>
      )}
      <Linha icone={<Pencil size={18} />}>
        <input value={r.observacao} onChange={(ev) => set({ observacao: ev.target.value })} placeholder="Observação" className="w-full bg-transparent py-2 text-[13px] outline-none" />
      </Linha>
      {!ehTransf && !editar && (
        <>
          <Linha icone={<Pin size={18} />}>
            <div className="flex items-center justify-between text-[13px] text-suave">
              {tipo === "receita" ? "Receita fixa" : "Despesa fixa"}
              <Toggle ligado={r.fixa} onChange={(v) => { set({ fixa: v }); if (v) setRepetir(false); }} cor={cor} />
            </div>
          </Linha>
          <Linha icone={<Repeat size={18} />}>
            <div className="flex items-center justify-between text-[13px] text-suave">
              {tipo === "cartao" ? "Parcelado" : "Repetir"}
              <Toggle ligado={repetir} onChange={(v) => { setRepetir(v); if (v) set({ fixa: false }); }} cor={cor} />
            </div>
          </Linha>
          <div className={`flex gap-4 ${repetir ? "" : "pointer-events-none opacity-40"}`}>
            <Linha>
              <div className="flex items-center gap-2 text-[13px]">
                <input type="number" min={2} max={480} value={vezes} onChange={(ev) => setVezes(Math.max(2, Number(ev.target.value) || 2))} className="w-full bg-transparent py-2 outline-none" />
                <span className="text-suave">vezes</span>
              </div>
            </Linha>
            {tipo !== "cartao" && (
              <div className="flex-1">
                <Linha>
                  <SelectLinha valor={periodo} onChange={(v) => setPeriodo(v)} opcoes={PERIODOS.map((p) => ({ id: p.id, rotulo: p.nome }))} />
                </Linha>
              </div>
            )}
          </div>
          {repetir && tipo === "cartao" && r.valor > 0 && (
            <p className="mt-2 text-[12px] text-suave">{vezes}x de {(r.valor / vezes / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
          )}
        </>
      )}
      {editar?.grupoId && (
        <div className="mt-5 rounded-xl bg-cabecalho p-3 text-[12.5px]">
          <p className="mb-2 font-medium">Esta transação se repete. Aplicar a alteração em:</p>
          {(["esta", "proximas", "todas"] as Escopo[]).map((op) => (
            <label key={op} className="mr-4 inline-flex items-center gap-1.5">
              <input type="radio" checked={escopo === op} onChange={() => setEscopo(op)} style={{ accentColor: cor }} />
              {op === "esta" ? "Somente esta" : op === "proximas" ? "Esta e as próximas" : "Todas"}
            </label>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Modal aberto onFechar={onFechar} titulo={titulo} largura={mais ? 720 : 340 + 120}>
      <div className={mais ? "grid gap-x-10 md:grid-cols-2" : ""}>
        {colunaPrincipal}
        {colunaDetalhes}
      </div>
      <div className="mt-6 flex items-center justify-end gap-2">
        {!editar && (
          <Botao tipo="texto" cor={cor} desativado={!valido || enviando} onClick={() => salvar(true)}>
            Salvar e criar nova
          </Botao>
        )}
        <Botao cor={cor} desativado={!valido || enviando} onClick={() => salvar(false)} className="min-w-[180px]">
          Salvar
        </Botao>
      </div>
    </Modal>
  );
}

function ContaPilula({ e, id }: { e: Estado; id?: string }) {
  const c = e.contas.find((x) => x.id === id);
  if (!c) return null;
  return (
    <Pilula cor={c.cor}>
      <BolaIcone icone={c.tipo === "carteira" ? "carteira" : "banco"} cor={c.cor} size={14} /> {c.nome}
    </Pilula>
  );
}

function SeletorTags({ e, valor, onChange }: { e: Estado; valor: string[]; onChange: (v: string[]) => void }) {
  const salvarTag = useLoja((s) => s.salvarTag);
  const [texto, setTexto] = useState("");
  const sugestoes = e.tags.filter((t) => !valor.includes(t.id) && t.nome.toLowerCase().includes(texto.toLowerCase())).slice(0, 6);
  function criar() {
    const nome = texto.trim();
    if (!nome) return;
    const existente = e.tags.find((t) => t.nome.toLowerCase() === nome.toLowerCase());
    const id = existente?.id ?? crypto.randomUUID();
    if (!existente) salvarTag({ id, nome });
    onChange([...valor, id]);
    setTexto("");
  }
  return (
    <div className="py-1.5">
      <div className="flex flex-wrap gap-1.5">
        {valor.map((id) => (
          <span key={id} className="flex items-center gap-1 rounded-full bg-roxo px-2 py-0.5 text-[11px] text-white">
            {e.tags.find((t) => t.id === id)?.nome}
            <button onClick={() => onChange(valor.filter((x) => x !== id))}><X size={10} /></button>
          </span>
        ))}
        <input
          value={texto}
          onChange={(ev) => setTexto(ev.target.value)}
          onKeyDown={(ev) => ev.key === "Enter" && (ev.preventDefault(), criar())}
          placeholder={valor.length ? "" : "Tags"}
          className="min-w-[80px] flex-1 bg-transparent text-[13px] outline-none"
        />
      </div>
      {texto && (
        <div className="mt-1 flex flex-wrap gap-1">
          {sugestoes.map((t) => (
            <button key={t.id} onClick={() => { onChange([...valor, t.id]); setTexto(""); }} className="rounded-full bg-cabecalho px-2 py-0.5 text-[11px]">
              {t.nome}
            </button>
          ))}
          {!sugestoes.some((t) => t.nome.toLowerCase() === texto.toLowerCase()) && (
            <button onClick={criar} className="rounded-full border border-roxo px-2 py-0.5 text-[11px] text-roxo">+ criar &quot;{texto}&quot;</button>
          )}
        </div>
      )}
    </div>
  );
}
