"use client";
// Contas do dia (aberta pelo toque na notificação): o que vence, com código do boleto, e "marcar como paga". Aceita ?dia=AAAA-MM-DD.
import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Copy, CreditCard, Undo2 } from "lucide-react";
import { Botao, Card, TituloPagina, aviso } from "@/components/ui";
import { AtivarNotificacoes } from "@/components/notificacoes/AtivarNotificacoes";
import { estadoAtual, useLoja } from "@/lib/store";
import { contasDoDia, somarDias } from "@/lib/lembretes";
import { dataBR, hoje, reais } from "@/lib/formato";

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const nomeDia = (d: string) => {
  const h = hoje();
  const rel = d === h ? "Hoje" : d === somarDias(h, 1) ? "Amanhã" : d === somarDias(h, -1) ? "Ontem" : null;
  const sem = SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()];
  return rel ? `${rel}, ${sem} ${dataBR(d).slice(0, 5)}` : `${sem[0].toUpperCase()}${sem.slice(1)}, ${dataBR(d).slice(0, 5)}`;
};

export default function Pagina() {
  return (
    <Suspense fallback={<TituloPagina>Contas a vencer</TituloPagina>}>
      <Vencimentos />
    </Suspense>
  );
}

function Vencimentos() {
  const params = useSearchParams();
  const router = useRouter();
  const pedido = params.get("dia");
  const dia = pedido && /^\d{4}-\d{2}-\d{2}$/.test(pedido) ? pedido : hoje();
  const transacoes = useLoja((s) => s.transacoes);
  const pagamentos = useLoja((s) => s.pagamentosFatura);
  const efetivar = useLoja((s) => s.efetivar);
  const { aPagar, pagas } = useMemo(() => {
    const e = estadoAtual();
    return {
      aPagar: contasDoDia(e, dia),
      pagas: e.transacoes.filter((t) => (t.tipo === "despesa" || t.tipo === "transferencia") && t.paga && !t.ignorar && t.data === dia && !t.bancoId),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia, transacoes, pagamentos]);
  const total = aPagar.reduce((s, c) => s + c.valor, 0);
  const ir = (d: string) => router.replace(`/vencimentos?dia=${d}`, { scroll: false });
  const copiar = (c: string) => navigator.clipboard.writeText(c).then(() => aviso("Código copiado"));

  return (
    <div className="mx-auto max-w-[640px] space-y-4">
      <TituloPagina>Contas a vencer</TituloPagina>
      <AtivarNotificacoes compacto />
      <Card className="p-5">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => ir(somarDias(dia, -1))} title="Dia anterior" className="rounded-full p-2 hover:bg-black/5"><ChevronLeft size={20} /></button>
          <div className="text-center">
            <h2 className="font-titulo text-[18px] font-bold">{nomeDia(dia)}</h2>
            <p className="text-[13px] text-suave">{aPagar.length ? `${aPagar.length} ${aPagar.length === 1 ? "conta" : "contas"} · ${reais(total)}` : "Nada a pagar neste dia"}</p>
          </div>
          <button onClick={() => ir(somarDias(dia, 1))} title="Próximo dia" className="rounded-full p-2 hover:bg-black/5"><ChevronRight size={20} /></button>
        </div>
        <div className="mt-3 flex justify-center gap-2">
          {[["Hoje", hoje()], ["Amanhã", somarDias(hoje(), 1)]].map(([r, d]) => (
            <button key={r} onClick={() => ir(d)} className={`rounded-full px-4 py-1.5 text-[12.5px] font-bold ${d === dia ? "bg-roxo text-white" : "bg-black/5"}`}>{r}</button>
          ))}
        </div>

        <ul className="mt-4 divide-y divide-black/5">
          {aPagar.map((c) => (
            <li key={c.id ?? c.cartaoId} className="py-3">
              <div className="flex items-center gap-3">
                {c.cartaoId && <CreditCard size={18} className="shrink-0 text-[#00796B]" />}
                <span className="min-w-0 flex-1 text-[14.5px] font-medium">{c.nome}</span>
                <span className="text-[15px] font-bold text-[#E53935]">{reais(c.valor)}</span>
              </div>
              {c.codigo && (
                <button onClick={() => copiar(c.codigo!)} className="mt-1.5 flex w-full items-center gap-2 rounded-lg bg-black/[0.04] px-3 py-2 text-left text-[12px] text-suave">
                  <span className="min-w-0 flex-1 break-all font-mono">{c.codigo}</span>
                  <Copy size={15} className="shrink-0" />
                </button>
              )}
              <div className="mt-2 flex justify-end">
                {c.id ? (
                  <Botao tipo="contorno" onClick={() => { efetivar(c.id!, true); aviso(`${c.nome.split(",")[0]}: paga ✅`); }}>Marcar como paga</Botao>
                ) : (
                  <Link href={`/fatura?cartao=${c.cartaoId}&fatura=${dia.slice(0, 7)}`} className="rounded-full px-5 py-2.5 text-[12.5px] font-bold uppercase tracking-wide text-[#00796B] hover:bg-black/5">Ver fatura</Link>
                )}
              </div>
            </li>
          ))}
        </ul>

        {pagas.length > 0 && (
          <>
            <h3 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-suave">Já pagas</h3>
            <ul className="mt-1 divide-y divide-black/5">
              {pagas.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5 text-[14px] text-suave">
                  <Check size={16} className="shrink-0 text-[#43A047]" />
                  <span className="min-w-0 flex-1 line-through">{t.descricao}</span>
                  <span>{reais(t.valor)}</span>
                  <button title="Desfazer" onClick={() => efetivar(t.id, false)} className="rounded-full p-1.5 hover:bg-black/5"><Undo2 size={15} /></button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
