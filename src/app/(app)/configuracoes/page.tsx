"use client";
// Configurações: Preferências, Dashboard (cards da tela inicial) e Dados e backup. Aceita ?aba=dashboard.
import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TituloPagina } from "@/components/ui";
import { AbasLargas } from "@/components/gestao/comum";
import { AbaDados, AbaDashboard, AbaPreferencias } from "@/components/gestao/configuracoes";

type Aba = "preferencias" | "dashboard" | "dados";
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "preferencias", rotulo: "Preferências" },
  { id: "dashboard", rotulo: "Dashboard" },
  { id: "dados", rotulo: "Dados e backup" },
];

export default function Pagina() {
  return (
    <Suspense fallback={<TituloPagina>Configurações</TituloPagina>}>
      <Configuracoes />
    </Suspense>
  );
}

function Configuracoes() {
  const params = useSearchParams();
  const router = useRouter();
  const caminho = usePathname();
  const pedida = params.get("aba");
  const aba: Aba = ABAS.some((a) => a.id === pedida) ? (pedida as Aba) : "preferencias";

  return (
    <div>
      <TituloPagina
        direita={
          <AbasLargas
            className="w-full sm:min-w-[420px]"
            ativa={aba}
            onChange={(id) => router.replace(id === "preferencias" ? caminho : `${caminho}?aba=${id}`, { scroll: false })}
            abas={ABAS}
          />
        }
      >
        Configurações
      </TituloPagina>
      {aba === "preferencias" && <AbaPreferencias />}
      {aba === "dashboard" && <AbaDashboard />}
      {aba === "dados" && <AbaDados />}
    </div>
  );
}
