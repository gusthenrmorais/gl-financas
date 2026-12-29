"use client";
// Notificações no celular: registra o service worker (public/sw.js) e liga/desliga o Web Push deste aparelho.
import { api } from "@/components/banco/Duvidas";

export type EstadoNotificacao = "sem-suporte" | "instalar-iphone" | "bloqueada" | "desligada" | "ligada";

const chave = () => process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const instalado = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export async function registrarSW() {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
}

export async function estadoNotificacao(): Promise<EstadoNotificacao> {
  if (typeof window === "undefined") return "sem-suporte";
  // No iPhone o Web Push só existe com o app adicionado à Tela de Início (iOS 16.4+)
  if (ehIphone() && !instalado()) return "instalar-iphone";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "sem-suporte";
  if (Notification.permission === "denied") return "bloqueada";
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "ligada" : "desligada";
}

function base64ParaBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** Precisa ser chamado num toque (o navegador só pede permissão com gesto da pessoa). */
export async function ligarNotificacoes(): Promise<EstadoNotificacao> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "bloqueada" : "desligada";
  const reg = (await registrarSW()) ?? (await navigator.serviceWorker.ready);
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(chave()) }));
  await api("/api/push", "POST", { inscricao: sub.toJSON(), aparelho: navigator.userAgent });
  await api("/api/push", "POST", { teste: true });
  return "ligada";
}

export async function desligarNotificacoes(): Promise<EstadoNotificacao> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api("/api/push", "DELETE", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  return "desligada";
}

export const testarNotificacao = () => api("/api/push", "POST", { teste: true });
