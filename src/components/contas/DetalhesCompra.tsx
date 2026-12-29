"use client";
// Detalhes de uma compra no cartão (botão ≡ da tabela da fatura).
import type { ReactNode } from "react";
import type { Estado, Transacao } from "@/lib/tipos";
import { dataBR, dataExtenso, reais } from "@/lib/formato";
import { datasFatura } from "@/lib/calculos";
import { descricaoCompleta } from "@/lib/lancamentos";
import { BolaIcone } from "@/lib/icones";
import { Modal } from "@/components/ui";
import { EtiquetaAnexo } from "@/components/Anexos";
import { DESPESA, IconeBandeira } from "./pecas";

function Item({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-linha py-2.5 text-[13px]">
      <span className="shrink-0 text-suave">{rotulo}</span>
      <span className="min-w-0 text-right">{children}</span>
    </div>
  );
}

export function DetalhesCompra({ e, t, onFechar }: { e: Estado; t: Transacao; onFechar: () => void }) {
  const cat = e.categorias.find((c) => c.id === t.categoriaId);
  const cartao = e.cartoes.find((c) => c.id === t.cartaoId);
  const tags = t.tags.map((id) => e.tags.find((x) => x.id === id)?.nome).filter(Boolean);
  return (
    <Modal aberto onFechar={onFechar} titulo="Detalhes da despesa" largura={440}>
      <p className="mb-2 font-titulo text-[24px] font-bold" style={{ color: DESPESA }}>{reais(t.valor)}</p>
      <Item rotulo="Descrição">{descricaoCompleta(t)}</Item>
      <Item rotulo="Data da compra">{dataBR(t.data)}</Item>
      <Item rotulo="Categoria">
        {cat ? (
          <span className="inline-flex items-center gap-2">
            <BolaIcone icone={cat.icone} cor={cat.cor} size={20} /> {cat.nome}
          </span>
        ) : (
          "Sem categoria"
        )}
      </Item>
      {cartao && (
        <Item rotulo="Cartão">
          <span className="inline-flex items-center gap-2">
            <IconeBandeira bandeira={cartao.bandeira} size={20} /> {cartao.nome}
          </span>
        </Item>
      )}
      {cartao && t.fatura && <Item rotulo="Fatura">vence em {dataExtenso(datasFatura(cartao, t.fatura).vencimento)}</Item>}
      {t.totalParcelas && <Item rotulo={t.fixa ? "Repetição" : "Parcela"}>{t.parcela} de {t.totalParcelas}</Item>}
      {t.fixa && <Item rotulo="Despesa fixa">Sim</Item>}
      {tags.length > 0 && <Item rotulo="Tags">{tags.join(", ")}</Item>}
      {t.observacao && <Item rotulo="Observação">{t.observacao}</Item>}
      {t.ignorar && <Item rotulo="Ignorada">Fora das somas e relatórios</Item>}
      {t.anexos.length > 0 && (
        <Item rotulo="Anexos">
          <span className="flex flex-wrap gap-2">
            {t.anexos.map((a, i) => <EtiquetaAnexo key={i} a={a} />)}
          </span>
        </Item>
      )}
    </Modal>
  );
}
