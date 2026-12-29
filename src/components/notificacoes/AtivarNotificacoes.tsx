"use client";
// Cartão "Notificações no celular": liga/desliga e explica como instalar no iPhone.
import { useEffect, useState } from "react";
import { Bell, BellOff, Share, SquarePlus } from "lucide-react";
import { Botao, Card, aviso } from "@/components/ui";
import { desligarNotificacoes, estadoNotificacao, ligarNotificacoes, testarNotificacao, type EstadoNotificacao } from "@/lib/notificacoes";

export function AtivarNotificacoes({ compacto }: { compacto?: boolean }) {
  const [estado, setEstado] = useState<EstadoNotificacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => void estadoNotificacao().then(setEstado), []);
  if (!estado || (compacto && estado === "ligada")) return null;

  const fazer = async (f: () => Promise<EstadoNotificacao | unknown>, msg?: string) => {
    setOcupado(true);
    try {
      const r = await f();
      if (typeof r === "string") setEstado(r as EstadoNotificacao);
      if (msg) aviso(msg);
    } catch (e) {
      aviso((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-roxo/10 text-roxo">{estado === "ligada" ? <Bell size={20} /> : <BellOff size={20} />}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-titulo text-[16px] font-bold">Notificações no celular</h2>
          <p className="mt-1 text-[13.5px] text-suave">
            {estado === "ligada" && "Ligadas neste aparelho. Você recebe as contas a vencer às 20h da véspera e às 14h do dia."}
            {estado === "desligada" && "Receba um aviso no celular às 20h da véspera e às 14h do dia em que vence uma conta. Ao tocar, abre a lista."}
            {estado === "bloqueada" && "As notificações do GL estão bloqueadas neste aparelho. Libere nos ajustes do navegador (ou do iPhone: Ajustes › Notificações › GL Finanças) e volte aqui."}
            {estado === "sem-suporte" && "Este navegador não recebe notificações. No Android use o Chrome; no iPhone, o Safari com o GL na Tela de Início."}
          </p>
          {estado === "instalar-iphone" && (
            <ol className="mt-2 space-y-1.5 text-[13.5px] text-suave">
              <li>No iPhone, as notificações só funcionam com o GL instalado:</li>
              <li className="flex items-center gap-1.5">1. Abra este site no <b>Safari</b> e toque em <Share size={15} className="inline" /> <b>Compartilhar</b>.</li>
              <li className="flex items-center gap-1.5">2. Toque em <SquarePlus size={15} className="inline" /> <b>Adicionar à Tela de Início</b>.</li>
              <li>3. Abra o GL pelo ícone novo e volte aqui para ligar.</li>
            </ol>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {estado === "desligada" && <Botao desativado={ocupado} onClick={() => fazer(ligarNotificacoes, "Pronto! Mandei uma notificação de teste.")}>Ligar notificações</Botao>}
            {estado === "ligada" && (
              <>
                <Botao desativado={ocupado} onClick={() => fazer(testarNotificacao, "Notificação de teste enviada.")}>Mandar teste</Botao>
                <Botao desativado={ocupado} tipo="texto" onClick={() => fazer(desligarNotificacoes, "Notificações desligadas neste aparelho.")}>Desligar</Botao>
              </>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
