"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TelaTransacoes } from "@/components/transacoes/TelaTransacoes";
import type { TipoRapido } from "@/components/transacoes/logica";

const TIPOS: TipoRapido[] = ["receita", "despesa", "transferencia", "cartao"];

function ComParametros() {
  const p = useSearchParams();
  const tipo = p.get("tipo");
  const conta = p.get("conta") ?? undefined;
  const tipoInicial: TipoRapido = TIPOS.includes(tipo as TipoRapido) ? (tipo as TipoRapido) : "todas";
  // key: se a URL mudar (vindo de outra tela), recomeça com os novos filtros
  return <TelaTransacoes key={p.toString()} tipoInicial={tipoInicial} contaInicial={conta} />;
}

export default function Pagina() {
  return (
    <Suspense fallback={null}>
      <ComParametros />
    </Suspense>
  );
}
