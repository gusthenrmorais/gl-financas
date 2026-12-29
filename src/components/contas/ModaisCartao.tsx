"use client";
// Novo/editar cartão, pagar fatura e cartões arquivados.
import { useState } from "react";
import { ArchiveRestore, CalendarCheck, CalendarDays, CreditCard, FileText, Landmark, Palette, Trash2, Undo2 } from "lucide-react";
import type { Bandeira, Cartao, Estado } from "@/lib/tipos";
import { BANDEIRAS } from "@/lib/inicial";
import { dataBR, hoje, nomeMes, novoId, partes, reais } from "@/lib/formato";
import { datasFatura, limiteDisponivel, pagoFatura, totalFatura } from "@/lib/calculos";
import { useLoja } from "@/lib/store";
import { aviso, Botao, Confirmar, InputValor, Linha, Modal, Pilula, SelectLinha } from "@/components/ui";
import { BolaInstituicao, IconeBandeira, Rotulo, SeletorCor, VERDE_CARTAO } from "./pecas";

const DIAS = Array.from({ length: 31 }, (_, i) => ({ id: String(i + 1), rotulo: String(i + 1) }));
const CORES_CARTAO = ["#00796B", "#820AD1", "#1A1F71", "#EC7000"];

function cartaoVazio(e: Estado): Cartao {
  return {
    id: novoId(),
    nome: "",
    bandeira: "visa",
    limite: 0,
    contaPagamentoId: e.contas.find((c) => !c.arquivada)?.id ?? "",
    diaFechamento: 1,
    diaVencimento: 5,
    cor: VERDE_CARTAO,
    arquivado: false,
  };
}

export function FormCartao({ e, editar, onFechar }: { e: Estado; editar?: Cartao; onFechar: () => void }) {
  const salvarCartao = useLoja((s) => s.salvarCartao);
  const [c, setC] = useState<Cartao>(() => editar ?? cartaoVazio(e));
  const contas = e.contas.filter((x) => !x.arquivada || x.id === c.contaPagamentoId);
  const conta = e.contas.find((x) => x.id === c.contaPagamentoId);
  const valido = c.nome.trim().length > 0 && !!conta;

  function salvar(novoDepois: boolean) {
    salvarCartao({ ...c, nome: c.nome.trim() });
    aviso(editar ? "Cartão atualizado" : "Cartão criado");
    if (novoDepois) setC(cartaoVazio(e));
    else onFechar();
  }

  return (
    <Modal aberto onFechar={onFechar} titulo={editar ? "Editar cartão de crédito" : "Novo cartão de crédito"} largura={440}>
      <p className="text-[12px] text-suave">Limite</p>
      <div className="border-b-[1.5px] pb-1" style={{ borderColor: VERDE_CARTAO }}>
        <InputValor valor={c.limite} onChange={(v) => setC({ ...c, limite: v })} cor={VERDE_CARTAO} autoFocus={!editar} />
      </div>
      <Linha icone={<FileText size={17} />}>
        <input
          value={c.nome}
          onChange={(ev) => setC({ ...c, nome: ev.target.value })}
          placeholder="Descrição"
          className="w-full bg-transparent py-2 text-[13px] outline-none"
        />
      </Linha>
      <Linha icone={<CreditCard size={17} />}>
        <SelectLinha<Bandeira>
          valor={c.bandeira}
          onChange={(v) => setC({ ...c, bandeira: v })}
          opcoes={BANDEIRAS.map((b) => ({ id: b.id, rotulo: b.nome }))}
          mostrar={
            <Pilula cor="#bdbdbd">
              <IconeBandeira bandeira={c.bandeira} size={20} /> {BANDEIRAS.find((b) => b.id === c.bandeira)?.nome}
            </Pilula>
          }
        />
      </Linha>
      <Linha icone={<Landmark size={17} />} erro={!conta ? "Escolha a conta que paga a fatura" : undefined}>
        <SelectLinha
          valor={c.contaPagamentoId}
          onChange={(v) => setC({ ...c, contaPagamentoId: v })}
          opcoes={contas.map((x) => ({ id: x.id, rotulo: x.nome }))}
          placeholder="Conta de pagamento"
          mostrar={
            conta && (
              <Pilula cor={conta.cor}>
                <BolaInstituicao id={conta.instituicao} size={14} /> {conta.nome}
              </Pilula>
            )
          }
        />
      </Linha>
      <Rotulo>Dia de fechamento</Rotulo>
      <Linha icone={<CalendarDays size={17} />}>
        <SelectLinha
          valor={String(c.diaFechamento)}
          onChange={(v) => setC({ ...c, diaFechamento: Number(v) })}
          opcoes={DIAS}
          mostrar={<Pilula cor="#bdbdbd">{c.diaFechamento}</Pilula>}
        />
      </Linha>
      <Rotulo>Dia do vencimento</Rotulo>
      <Linha icone={<CalendarCheck size={17} />}>
        <SelectLinha
          valor={String(c.diaVencimento)}
          onChange={(v) => setC({ ...c, diaVencimento: Number(v) })}
          opcoes={DIAS}
          mostrar={<Pilula cor="#bdbdbd">{c.diaVencimento}</Pilula>}
        />
      </Linha>
      <div className="mt-4 flex items-start gap-4">
        <Palette size={17} className="mt-0.5 shrink-0 text-suave" />
        <div className="flex-1">
          <p className="mb-2.5 text-[13px] text-suave">Cor do cartão</p>
          <SeletorCor valor={c.cor} onChange={(cor) => setC({ ...c, cor })} sugeridas={CORES_CARTAO} cor={VERDE_CARTAO} />
        </div>
      </div>
      {editar && (editar.diaFechamento !== c.diaFechamento || editar.diaVencimento !== c.diaVencimento) && (
        <p className="mt-4 rounded-xl bg-cabecalho p-3 text-[12px] text-suave">
          As compras à vista deste cartão vão ser recalculadas pras novas datas. As parceladas ficam nas faturas em que já estão.
        </p>
      )}
      <div className="mt-6 flex items-center justify-end gap-2">
        {!editar && (
          <Botao tipo="texto" cor={VERDE_CARTAO} desativado={!valido} onClick={() => salvar(true)}>
            Salvar e criar novo
          </Botao>
        )}
        <Botao cor={VERDE_CARTAO} desativado={!valido} onClick={() => salvar(false)} className="min-w-[150px]">
          Salvar
        </Botao>
      </div>
    </Modal>
  );
}

/** Pagar (total ou parte) uma fatura e desfazer pagamentos já feitos. */
export function PagarFatura({ e, cartao, fatura, onFechar }: { e: Estado; cartao: Cartao; fatura: string; onFechar: () => void }) {
  const pagarFatura = useLoja((s) => s.pagarFatura);
  const removerPagamento = useLoja((s) => s.removerPagamento);
  const total = totalFatura(e, cartao.id, fatura);
  const pago = pagoFatura(e, cartao.id, fatura);
  const falta = Math.max(0, total - pago);
  const [valor, setValor] = useState(falta);
  const [data, setData] = useState(hoje());
  const [contaId, setContaId] = useState(
    e.contas.some((c) => c.id === cartao.contaPagamentoId) ? cartao.contaPagamentoId : (e.contas.find((c) => !c.arquivada)?.id ?? ""),
  );
  const conta = e.contas.find((c) => c.id === contaId);
  const pagamentos = e.pagamentosFatura.filter((p) => p.cartaoId === cartao.id && p.fatura === fatura).sort((a, b) => a.data.localeCompare(b.data));
  const { vencimento } = datasFatura(cartao, fatura);
  const { ano } = partes(fatura + "-01");

  function pagar() {
    pagarFatura({ cartaoId: cartao.id, fatura, contaId, valor, data });
    aviso(valor >= falta ? "Fatura paga" : "Pagamento parcial registrado");
    onFechar();
  }

  return (
    <Modal aberto onFechar={onFechar} titulo="Pagar fatura" largura={440}>
      <div className="flex items-center gap-3 rounded-xl bg-cabecalho px-3 py-2.5 text-[13px]">
        <IconeBandeira bandeira={cartao.bandeira} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{cartao.nome}</p>
          <p className="text-[12px] text-suave">
            Fatura de {nomeMes(fatura, false)} {ano} · vence em {dataBR(vencimento)}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
        <div>
          <p className="text-suave">Total</p>
          <p className="font-bold text-despesa">{reais(total)}</p>
        </div>
        <div>
          <p className="text-suave">Já pago</p>
          <p className="font-bold">{reais(pago)}</p>
        </div>
        <div>
          <p className="text-suave">Falta</p>
          <p className="font-bold" style={{ color: VERDE_CARTAO }}>{reais(falta)}</p>
        </div>
      </div>

      {falta > 0 && (
        <>
          <Rotulo>Valor do pagamento</Rotulo>
          <div className="border-b-[1.5px] pb-1" style={{ borderColor: VERDE_CARTAO }}>
            <InputValor valor={valor} onChange={setValor} cor={VERDE_CARTAO} />
          </div>
          {valor > 0 && valor < falta && <p className="mt-1 text-[11.5px] text-suave">Pagamento parcial: ficam {reais(falta - valor)} em aberto.</p>}
          <Linha icone={<CalendarDays size={17} />}>
            <input type="date" value={data} onChange={(ev) => setData(ev.target.value || hoje())} className="w-full bg-transparent py-2 text-[13px] outline-none" />
          </Linha>
          <Linha icone={<Landmark size={17} />}>
            <SelectLinha
              valor={contaId}
              onChange={setContaId}
              opcoes={e.contas.filter((c) => !c.arquivada || c.id === contaId).map((c) => ({ id: c.id, rotulo: c.nome }))}
              placeholder="Conta"
              mostrar={
                conta && (
                  <Pilula cor={conta.cor}>
                    <BolaInstituicao id={conta.instituicao} size={14} /> {conta.nome}
                  </Pilula>
                )
              }
            />
          </Linha>
          <div className="mt-6 flex justify-end gap-2">
            <Botao tipo="texto" cor={VERDE_CARTAO} onClick={onFechar}>Cancelar</Botao>
            <Botao cor={VERDE_CARTAO} desativado={valor <= 0 || !contaId} onClick={pagar} className="min-w-[150px]">
              Pagar
            </Botao>
          </div>
        </>
      )}
      {falta === 0 && total > 0 && <p className="mt-4 text-center text-[13px] font-medium" style={{ color: VERDE_CARTAO }}>Esta fatura já está paga.</p>}
      {total === 0 && <p className="mt-4 text-center text-[13px] text-suave">Nenhuma despesa nesta fatura.</p>}

      {pagamentos.length > 0 && (
        <div className="mt-6">
          <p className="mb-1 text-[12.5px] font-medium">Pagamentos feitos</p>
          {pagamentos.map((p) => (
            <div key={p.id} className="flex items-center gap-3 border-b border-linha py-2 text-[12.5px]">
              <span className="text-suave">{dataBR(p.data)}</span>
              <span className="flex-1 truncate">{e.contas.find((c) => c.id === p.contaId)?.nome ?? "Conta excluída"}</span>
              <b>{reais(p.valor)}</b>
              <button title="Desfazer pagamento" className="rounded-full p-1.5 text-suave hover:bg-black/5 hover:text-despesa" onClick={() => { removerPagamento(p.id); aviso("Pagamento desfeito"); }}>
                <Undo2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function CartoesArquivados({ e, onFechar }: { e: Estado; onFechar: () => void }) {
  const salvarCartao = useLoja((s) => s.salvarCartao);
  const removerCartao = useLoja((s) => s.removerCartao);
  const [excluir, setExcluir] = useState<Cartao | null>(null);
  const lista = e.cartoes.filter((c) => c.arquivado);
  return (
    <Modal aberto onFechar={onFechar} titulo="Cartões arquivados" largura={440}>
      {!lista.length && <p className="py-8 text-center text-[13px] text-suave">Nenhum cartão arquivado</p>}
      {lista.map((c) => (
        <div key={c.id} className="flex items-center gap-3 border-b border-linha py-3">
          <IconeBandeira bandeira={c.bandeira} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium">{c.nome}</p>
            <p className="text-[12px] text-suave">Limite disponível {reais(limiteDisponivel(e, c))}</p>
          </div>
          <button title="Desarquivar" className="rounded-full p-2 text-suave hover:bg-black/5" onClick={() => { salvarCartao({ ...c, arquivado: false }); aviso("Cartão desarquivado"); }}>
            <ArchiveRestore size={17} />
          </button>
          <button title="Excluir" className="rounded-full p-2 text-despesa hover:bg-black/5" onClick={() => setExcluir(c)}>
            <Trash2 size={17} />
          </button>
        </div>
      ))}
      <ConfirmarExcluirCartao cartao={excluir} onFechar={() => setExcluir(null)} onConfirmar={(id) => removerCartao(id)} />
    </Modal>
  );
}

export function ConfirmarExcluirCartao({ cartao, onFechar, onConfirmar }: { cartao: Cartao | null; onFechar: () => void; onConfirmar: (id: string) => void }) {
  return (
    <Confirmar
      aberto={!!cartao}
      titulo="Excluir cartão"
      onFechar={onFechar}
      onConfirmar={() => {
        if (cartao) {
          onConfirmar(cartao.id);
          aviso("Cartão excluído");
        }
      }}
    >
      Excluir o cartão <b>{cartao?.nome}</b>? Todas as compras e pagamentos de fatura dele também serão apagados. Não dá pra desfazer.
      Se quiser só tirar da tela, use “Arquivar”.
    </Confirmar>
  );
}

