"use client";
// Sincronização com a nuvem (Supabase), pra todo mundo da casa ver os mesmos dados em qualquer aparelho.
// Os dados da casa são um documento só (tabela `casa`). O navegador guarda uma cópia (localStorage) e
// manda as mudanças com controle de versão: se os dois gravarem ao mesmo tempo, quem chegou depois recarrega.
// Sem NEXT_PUBLIC_SUPABASE_URL o app funciona só no navegador, como antes.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import { dadosDe, useLoja, type Loja } from "./store";
import type { Estado } from "./tipos";
import { estadoInicial } from "./inicial";
import { aviso } from "@/components/ui";
import { aplicarAcoes, type Acao } from "./conciliacao";
import { conhecidos, despesasNovas } from "./avisoLancamento";

const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE_SB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const syncLigado = () => Boolean(URL_SB && CHAVE_SB);

let cliente: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!cliente) cliente = createClient(URL_SB!, CHAVE_SB!, { auth: { persistSession: true, detectSessionInUrl: true } });
  return cliente;
}

export type StatusSync = "local" | "carregando" | "salvo" | "salvando" | "offline" | "erro";
export const useSync = create<{ status: StatusSync; email: string }>()(() => ({ status: "local", email: "" }));

interface Meta {
  casaId: string;
  versao: number;
  pendente: boolean; // há mudança local que ainda não subiu
}
const CHAVE_META = "gl-financas-sync";
const lerMeta = (): Meta | null => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_META) ?? "null");
  } catch {
    return null;
  }
};
const gravarMeta = (m: Meta) => localStorage.setItem(CHAVE_META, JSON.stringify(m));

let meta: Meta | null = null;
let aplicandoRemoto = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let salvando = false;
let iniciado = false;
let aguardandoAplicado: string[] = []; // movimentações do banco aplicadas aqui que ainda não subiram pra nuvem
let aplicando = false;
let salvos = conhecidos([]); // transações que já estavam na nuvem (pra saber o que foi lançado aqui)

/** Avisa o celular da outra pessoa das despesas lançadas neste aparelho. Falha em silêncio. */
async function avisarLancamentos(ids: string[]) {
  if (!ids.length) return;
  try {
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token;
    if (token) await fetch("/api/push/lancamento", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: ids.slice(0, 20) }) });
  } catch {}
}

/**
 * Traz pro app o que o robô/banco deixou pronto (tabela extrato). Idempotente: o que já tem bancoId não entra de novo.
 * Só marca como aplicado depois que o documento com as mudanças foi salvo na nuvem.
 */
export async function aplicarExtrato() {
  if (!meta || aplicando) return;
  aplicando = true;
  try {
    const { data, error } = await supabase().from("extrato").select("id, acao").eq("situacao", "pronto").eq("aplicado", false).limit(500);
    if (error || !data?.length) return;
    const st = useLoja.getState();
    const mudou = aplicarAcoes(dadosDe(st as Loja), data.map((d) => d.acao as Acao).filter(Boolean));
    const ids = data.map((d) => d.id as string);
    if (mudou.transacoes === st.transacoes && mudou.pagamentosFatura === st.pagamentosFatura && mudou.tags === st.tags) {
      await supabase().from("extrato").update({ aplicado: true }).in("id", ids); // já estava tudo no app
      return;
    }
    aguardandoAplicado = [...new Set([...aguardandoAplicado, ...ids])];
    useLoja.setState(mudou); // dispara o salvar
  } finally {
    aplicando = false;
  }
}

function aplicar(dados: Estado) {
  aplicandoRemoto = true;
  useLoja.getState().substituirEstado(dados);
  aplicandoRemoto = false;
}

async function baixar(): Promise<boolean> {
  const { data, error } = await supabase().from("casa").select("id, versao, dados").limit(1).maybeSingle();
  if (error) throw error;
  if (!data) return false;
  // Casa recém-criada pelo SQL de instalação vem vazia ({}): começa do estado inicial e manda pra nuvem.
  const nova = !Array.isArray((data.dados as Partial<Estado> | null)?.contas);
  const dados = nova ? estadoInicial() : (data.dados as Estado);
  aplicar(dados);
  salvos = conhecidos(dados.transacoes ?? []);
  meta = { casaId: data.id, versao: data.versao, pendente: nova };
  gravarMeta(meta);
  return true;
}

async function salvar() {
  if (!meta || salvando) return;
  salvando = true;
  useSync.setState({ status: "salvando" });
  try {
    const dados = dadosDe(useLoja.getState() as Loja);
    const { data, error } = await supabase().rpc("salvar_casa", {
      p_id: meta.casaId,
      p_dados: dados,
      p_versao: meta.versao,
    });
    if (error) throw error;
    if (data == null) {
      // outra pessoa gravou antes: fica valendo o que está na nuvem
      aguardandoAplicado = [];
      await baixar();
      void aplicarExtrato();
      aviso("A outra pessoa mudou os dados ao mesmo tempo. Atualizei a tela: confira seu último lançamento.");
    } else {
      meta = { ...meta, versao: Number(data), pendente: false };
      gravarMeta(meta);
      const novas = despesasNovas(salvos, dados.transacoes);
      salvos = conhecidos(dados.transacoes);
      void avisarLancamentos(novas);
      if (aguardandoAplicado.length) {
        const ids = aguardandoAplicado;
        aguardandoAplicado = [];
        await supabase().from("extrato").update({ aplicado: true }).in("id", ids);
      }
    }
    useSync.setState({ status: "salvo" });
  } catch {
    useSync.setState({ status: navigator.onLine ? "erro" : "offline" });
    timer = setTimeout(salvar, 15000); // tenta de novo
  } finally {
    salvando = false;
  }
}

/** Confere se a outra pessoa mudou algo (só a versão, que é leve). */
async function conferir() {
  if (!meta || meta.pendente || salvando) return;
  const { data } = await supabase().from("casa").select("versao").eq("id", meta.casaId).maybeSingle();
  if (data && data.versao !== meta.versao) await baixar();
  await aplicarExtrato();
}

/**
 * Liga a sincronização depois do login. Devolve false se o usuário não é membro de nenhuma casa.
 */
export async function iniciarSync(): Promise<boolean> {
  if (!syncLigado() || iniciado) return true;
  useSync.setState({ status: "carregando" });
  const { data: sessao } = await supabase().auth.getSession();
  useSync.setState({ email: sessao.session?.user.email ?? "" });

  const { data: casa, error } = await supabase().from("casa").select("id, versao").limit(1).maybeSingle();
  if (error) {
    useSync.setState({ status: "offline" }); // sem internet: segue com a cópia do navegador
  } else if (!casa) {
    return false;
  } else {
    const local = lerMeta();
    if (local && local.casaId === casa.id && local.pendente && local.versao === casa.versao) {
      meta = local;
      await salvar(); // mudanças feitas offline sobem agora
    } else {
      if (local?.pendente && local.versao !== casa.versao)
        aviso("Havia mudanças neste aparelho que não subiram e a outra pessoa também mexeu. Ficou valendo a versão da nuvem.");
      if (!local || local.casaId !== casa.id || local.versao !== casa.versao) {
        await baixar();
        if (meta?.pendente) await salvar(); // casa nova: guarda o estado inicial
      } else meta = local;
    }
    useSync.setState({ status: "salvo" });
  }
  meta ??= lerMeta();
  iniciado = true;
  // Cópia do navegador já igual à nuvem: o que está aqui conta como salvo. Com mudança offline pendente, o salvar acima já contou.
  if (!meta?.pendente) salvos = conhecidos(useLoja.getState().transacoes);

  useLoja.subscribe((s, antes) => {
    if (aplicandoRemoto || !meta) return;
    const a = dadosDe(s), b = dadosDe(antes);
    if ((Object.keys(a) as (keyof Estado)[]).every((k) => a[k] === b[k])) return;
    meta = { ...meta, pendente: true };
    gravarMeta(meta);
    clearTimeout(timer);
    timer = setTimeout(salvar, 1200);
  });
  setInterval(conferir, 20000);
  window.addEventListener("focus", conferir);
  window.addEventListener("online", () => meta?.pendente && salvar());
  void aplicarExtrato();
  return true;
}

export async function sair() {
  if (meta?.pendente) await salvar();
  await supabase().auth.signOut();
  localStorage.removeItem(CHAVE_META);
  localStorage.removeItem("gl-financas");
  window.location.replace("/entrar"); // recarrega do zero, sem nada do usuário na memória
}
