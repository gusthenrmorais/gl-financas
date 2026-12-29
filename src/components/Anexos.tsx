"use client";
// Boleto/recibo da transação: enviar pra nuvem, etiqueta com o nome e a tela que mostra o arquivo dentro do app.
import { useEffect, useState } from "react";
import { create } from "zustand";
import { Download, ExternalLink, Paperclip, X } from "lucide-react";
import type { Anexo } from "@/lib/tipos";
import { MAX_ANEXO, tipoReal } from "@/lib/anexo-tipos";
import { supabase, syncLigado } from "@/lib/sync";
import { Modal } from "./ui";

async function chamar(caminho: string, init: RequestInit = {}) {
  const { data } = await supabase().auth.getSession();
  const r = await fetch(caminho, { ...init, headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro ?? `Erro ${r.status}`);
  return r;
}

/** Foto de celular passa fácil de 4 MB: diminui antes de enviar (continua legível). */
async function reduzirFoto(f: File): Promise<Blob> {
  if (!f.type.startsWith("image/") || f.size < 1_000_000) return f;
  try {
    const img = await createImageBitmap(f);
    const escala = Math.min(1, 2200 / Math.max(img.width, img.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(img.width * escala);
    tela.height = Math.round(img.height * escala);
    tela.getContext("2d")!.drawImage(img, 0, 0, tela.width, tela.height);
    const menor = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/jpeg", 0.85));
    return menor && menor.size < f.size ? menor : f;
  } catch {
    return f;
  }
}

/** Envia o arquivo e devolve o anexo pronto pra gravar na transação. */
export async function enviarAnexo(f: File): Promise<Anexo> {
  const corpo = await reduzirFoto(f);
  if (corpo.size > MAX_ANEXO) throw new Error("Arquivo grande demais (máximo 4 MB).");
  const tipo = tipoReal(new Uint8Array(await corpo.slice(0, 16).arrayBuffer()));
  if (!tipo) throw new Error("Anexe um PDF ou uma foto (JPG, PNG ou WebP).");
  if (!syncLigado()) {
    const dataUrl = await new Promise<string>((ok, erro) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result));
      fr.onerror = () => erro(new Error("Não consegui ler o arquivo."));
      fr.readAsDataURL(corpo);
    });
    return { nome: f.name, tipo, dataUrl };
  }
  const { caminho } = await (await chamar("/api/anexos", { method: "POST", body: corpo })).json();
  return { nome: f.name, tipo, caminho };
}

const useVer = create<{ anexo: Anexo | null }>()(() => ({ anexo: null }));
export const verAnexo = (anexo: Anexo) => useVer.setState({ anexo });

export function EtiquetaAnexo({ a, onRemover }: { a: Anexo; onRemover?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-linha bg-cabecalho px-3 py-1 text-[12px]">
      <Paperclip size={12} className="shrink-0" />
      <button type="button" title={`Ver ${a.nome}`} onClick={() => verAnexo(a)} className="max-w-[180px] truncate font-medium hover:underline">{a.nome}</button>
      {onRemover && <button type="button" aria-label={`Remover ${a.nome}`} onClick={onRemover} className="text-suave hover:text-despesa"><X size={12} /></button>}
    </span>
  );
}

export function VerAnexoHost() {
  const anexo = useVer((s) => s.anexo);
  return anexo ? <Ver key={anexo.caminho ?? anexo.nome} a={anexo} /> : null;
}

const fechar = () => useVer.setState({ anexo: null });

function Ver({ a }: { a: Anexo }) {
  const [url, setUrl] = useState("");
  const [erro, setErro] = useState("");
  useEffect(() => {
    let vivo = true, criada = "";
    (async () => {
      const r = a.caminho ? await chamar(`/api/anexos?caminho=${encodeURIComponent(a.caminho)}`) : await fetch(a.dataUrl ?? "");
      const blob = await r.blob();
      if (!vivo) return;
      criada = URL.createObjectURL(blob);
      setUrl(criada);
    })().catch((e) => vivo && setErro((e as Error).message || "Não consegui abrir o arquivo."));
    return () => {
      vivo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [a]);
  const acao = "inline-flex items-center gap-2 rounded-full border border-linha px-4 py-2 text-[13px] font-medium";
  return (
    <Modal aberto onFechar={fechar} titulo={<span className="break-all text-[16px]">{a.nome}</span>} largura={820}>
      {erro ? (
        <p className="py-10 text-center text-[13px] text-despesa">{erro}</p>
      ) : !url ? (
        <p className="py-10 text-center text-[13px] text-suave">Abrindo o arquivo...</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <a href={url} target="_blank" rel="noreferrer" className={acao}><ExternalLink size={14} /> Abrir em tela cheia</a>
            <a href={url} download={a.nome} className={acao}><Download size={14} /> Baixar</a>
          </div>
          {a.tipo === "application/pdf" ? (
            <iframe src={url} title={a.nome} className="h-[68dvh] w-full rounded-xl border border-linha bg-white" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={a.nome} className="mx-auto max-h-[70dvh] rounded-xl" />
          )}
        </>
      )}
    </Modal>
  );
}
