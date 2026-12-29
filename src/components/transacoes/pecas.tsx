"use client";
// Peças reaproveitadas pela lista de Transações e pelo Calendário.
import { useEffect, useRef, useState } from "react";
import { Check, CreditCard, MoreVertical } from "lucide-react";
import type { Escopo } from "@/lib/store";
import { useLoja } from "@/lib/store";
import { useUI } from "@/lib/ui-estado";
import { reais } from "@/lib/formato";
import { descricaoCompleta } from "@/lib/lancamentos";
import { ACEITA_ANEXO } from "@/lib/anexo-tipos";
import { enviarAnexo } from "@/components/Anexos";
import type { Estado, Transacao } from "@/lib/tipos";
import { aviso, Botao, Modal, useFora, type ItemMenu } from "@/components/ui";

export const COR_VALOR: Record<Transacao["tipo"], string> = {
  despesa: "#F44336",
  cartao: "#F44336",
  receita: "#4CAF50",
  transferencia: "#2962FF",
};

/** Nome da conta da linha: conta, cartão ou "Origem → Destino". */
export function textoConta(e: Estado, t: Transacao): string {
  const conta = (id?: string) => e.contas.find((c) => c.id === id)?.nome ?? "—";
  if (t.tipo === "cartao") return e.cartoes.find((c) => c.id === t.cartaoId)?.nome ?? "—";
  if (t.tipo === "transferencia") return `${conta(t.contaId)} → ${conta(t.contaDestinoId)}`;
  return conta(t.contaId);
}

export function nomeTipo(t: Transacao): string {
  return t.tipo === "receita" ? "receita" : t.tipo === "transferencia" ? "transferência" : "despesa";
}

const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Bolinha de situação: vermelha "!" pendente, verde ✓ efetivada, ícone de cartão no cartão. */
export function Situacao({ t, onClick }: { t: Pick<Transacao, "tipo" | "paga">; onClick?: () => void }) {
  let conteudo;
  if (t.tipo === "cartao")
    conteudo = (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-cartao text-white" title="Cartão de crédito">
        <CreditCard size={11} />
      </span>
    );
  else if (t.paga)
    conteudo = (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-receita text-white" title="Efetivada">
        <Check size={12} strokeWidth={3} />
      </span>
    );
  else
    conteudo = (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-despesa text-[12px] font-bold text-white" title="Pendente">
        !
      </span>
    );
  if (!onClick || t.tipo === "cartao") return conteudo;
  return (
    <button onClick={onClick} aria-label={t.paga ? "Desefetivar" : "Efetivar"} className="rounded-full hover:brightness-110">
      {conteudo}
    </button>
  );
}

/** Abre o formulário de edição (compra no cartão edita a compra). */
export function editar(t: Transacao) {
  useUI.getState().abrirForm({ tipo: t.tipo, editar: t });
}

/** Despesa ↔ transferência: abre o formulário do outro tipo já com os dados; ao salvar, a mesma transação muda de tipo. */
export function converter(e: Estado, t: Transacao) {
  if (t.tipo === "transferencia") {
    const cat = e.categorias.find((c) => c.tipo === "despesa" && !c.arquivada);
    useUI.getState().abrirForm({ tipo: "despesa", editar: { ...t, tipo: "despesa", contaDestinoId: undefined, categoriaId: cat?.id } });
  } else {
    useUI.getState().abrirForm({ tipo: "transferencia", editar: { ...t, tipo: "transferencia", categoriaId: undefined, contaDestinoId: undefined } });
  }
}

export function efetivarComAviso(t: Transacao) {
  useLoja.getState().efetivar(t.id, !t.paga);
  aviso(t.paga ? "Transação marcada como pendente." : "Transação efetivada com sucesso.");
}

/** Input de arquivo escondido; `abrir(t)` pede o arquivo e anexa na transação. */
export function useAnexar() {
  const ref = useRef<HTMLInputElement>(null);
  const [alvo, setAlvo] = useState<Transacao | null>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept={ACEITA_ANEXO}
      className="hidden"
      onChange={(ev) => {
        const f = ev.target.files?.[0];
        ev.target.value = "";
        if (!f || !alvo) return;
        aviso("Enviando o arquivo...");
        enviarAnexo(f)
          .then((a) => {
            const atual = useLoja.getState().transacoes.find((x) => x.id === alvo.id);
            if (!atual) return;
            useLoja.getState().editarTransacao(alvo.id, { anexos: [...atual.anexos, a] }, "esta");
            aviso("Arquivo anexado com sucesso.");
          })
          .catch((e) => aviso((e as Error).message));
      }}
    />
  );
  return {
    input,
    abrir: (t: Transacao) => {
      setAlvo(t);
      setTimeout(() => ref.current?.click(), 0);
    },
  };
}

/** Modal "Deletar despesa" com descrição e valor; em repetição/parcelado pergunta o escopo. */
export function ModalDeletar({ t, onFechar }: { t: Transacao | null; onFechar: () => void }) {
  const [escopo, setEscopo] = useState<Escopo>("esta");
  if (!t) return null;
  const nome = nomeTipo(t);
  const deletar = () => {
    useLoja.getState().removerTransacao(t.id, t.grupoId ? escopo : "esta");
    aviso(`${maiuscula(nome)} deletada com sucesso.`);
    onFechar();
  };
  return (
    <Modal aberto onFechar={onFechar} titulo={`Deletar ${nome}`} largura={420}>
      <div className="grid grid-cols-2 gap-4 text-[13px]">
        <div>
          <div className="text-[12px] font-medium">Descrição</div>
          <div className="mt-0.5 text-suave">{descricaoCompleta(t)}</div>
        </div>
        <div>
          <div className="text-[12px] font-medium">Valor</div>
          <div className="mt-0.5 text-suave">{reais(t.valor)}</div>
        </div>
      </div>
      {t.grupoId && (
        <div className="mt-5 space-y-2 text-[13px]">
          <div className="text-[12px] font-medium">Esta transação se repete. Deletar:</div>
          {(
            [
              ["esta", "Somente esta"],
              ["proximas", "Esta e as próximas"],
              ["todas", "Todas"],
            ] as const
          ).map(([id, rotulo]) => (
            <label key={id} className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="escopo-deletar" checked={escopo === id} onChange={() => setEscopo(id)} className="accent-[#F44336]" />
              {rotulo}
            </label>
          ))}
        </div>
      )}
      <div className="mt-6 flex justify-between">
        <Botao tipo="contorno" cor="#F44336" onClick={onFechar}>Cancelar</Botao>
        <Botao cor="#F44336" onClick={deletar}>Deletar</Botao>
      </div>
    </Modal>
  );
}

/** Menu ⋮ que abre em posição fixa (não é cortado pela rolagem da tabela). */
export function MenuLinha({ itens }: { itens: ItemMenu[] }) {
  const [pos, setPos] = useState<{ x: number; y: number; acima: boolean } | null>(null);
  const fechar = () => setPos(null);
  const ref = useFora<HTMLDivElement>(fechar);
  useEffect(() => {
    if (!pos) return;
    window.addEventListener("scroll", fechar, true);
    window.addEventListener("resize", fechar);
    return () => {
      window.removeEventListener("scroll", fechar, true);
      window.removeEventListener("resize", fechar);
    };
  }, [pos]);
  return (
    <div ref={ref} className="inline-block">
      <button
        aria-label="Ações"
        onClick={(ev) => {
          if (pos) return fechar();
          const r = ev.currentTarget.getBoundingClientRect();
          const acima = r.bottom + 44 * itens.length + 16 > window.innerHeight;
          setPos({ x: window.innerWidth - r.right, y: acima ? window.innerHeight - r.top + 4 : r.bottom + 4, acima });
        }}
        className="rounded-full p-1.5 text-suave hover:bg-black/5"
      >
        <MoreVertical size={16} />
      </button>
      {pos && (
        <div
          className="fixed z-40 min-w-[210px] rounded-xl bg-superficie py-1.5 text-left sombra-2"
          style={pos.acima ? { right: pos.x, bottom: pos.y } : { right: pos.x, top: pos.y }}
        >
          {itens.map((i) => (
            <button
              key={i.rotulo}
              onClick={() => {
                fechar();
                i.onClick();
              }}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13.5px] hover:bg-black/5"
            >
              <span className="text-suave">{i.icone}</span>
              {i.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
