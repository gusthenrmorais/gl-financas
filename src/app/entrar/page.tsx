"use client";
// Login. Quem recebe o convite (ou pede "esqueci a senha") volta pra cá pelo link do e-mail e cria a senha.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Shell";
import { supabase, syncLigado } from "@/lib/sync";

type Modo = "entrar" | "criar-senha" | "esqueci" | "enviado";

export default function Entrar() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!syncLigado()) {
      router.replace("/dashboard");
      return;
    }
    // link do convite ou de "esqueci a senha": o Supabase abre a sessão e a pessoa cria a senha
    const veioDoEmail = /type=(invite|recovery|signup|magiclink)/.test(window.location.hash + window.location.search);
    const { data } = supabase().auth.onAuthStateChange((evento, sessao) => {
      if (evento === "PASSWORD_RECOVERY" || (veioDoEmail && sessao)) setModo("criar-senha");
    });
    supabase().auth.getSession().then(({ data: d }) => {
      if (d.session && !veioDoEmail) router.replace("/dashboard");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    setErro("");
    setOcupado(true);
    try {
      if (modo === "entrar") {
        const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) throw new Error("E-mail ou senha incorretos.");
        router.replace("/dashboard");
      } else if (modo === "criar-senha") {
        if (senha.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
        const { error } = await supabase().auth.updateUser({ password: senha });
        if (error) throw new Error("Não consegui salvar a senha. Peça um link novo.");
        window.history.replaceState(null, "", "/entrar");
        router.replace("/dashboard");
      } else if (modo === "esqueci") {
        const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/entrar` });
        if (error) throw new Error("Não consegui mandar o e-mail. Tente de novo daqui a pouco.");
        setModo("enviado");
      }
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const campo = "h-11 w-full rounded-full border border-[#d6d6d6] bg-white px-5 text-[14px] outline-none focus:border-roxo";
  return (
    <main className="flex min-h-screen items-center justify-center bg-fundo px-5">
      <form onSubmit={enviar} className="flex w-full max-w-[380px] flex-col items-center gap-4 rounded-[25px] bg-superficie p-8 sombra">
        <Logo tamanho={52} />
        <h1 className="font-titulo text-[22px] font-bold">
          {modo === "criar-senha" ? "Crie sua senha" : modo === "esqueci" || modo === "enviado" ? "Recuperar senha" : "GL Finanças"}
        </h1>
        {modo === "enviado" ? (
          <p className="text-center text-[14px] text-suave">Mandamos um link pro seu e-mail. Abra e crie uma senha nova.</p>
        ) : (
          <>
            {modo !== "criar-senha" && (
              <input className={campo} type="email" placeholder="E-mail" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            )}
            {modo !== "esqueci" && (
              <input
                className={campo}
                type="password"
                placeholder={modo === "criar-senha" ? "Nova senha (mín. 8)" : "Senha"}
                autoComplete={modo === "criar-senha" ? "new-password" : "current-password"}
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            )}
            {erro && <p className="text-center text-[13px] text-despesa">{erro}</p>}
            <button disabled={ocupado} className="h-11 w-full rounded-full bg-roxo text-[14px] font-bold text-white disabled:opacity-60">
              {ocupado ? "Aguarde…" : modo === "entrar" ? "ENTRAR" : modo === "criar-senha" ? "SALVAR SENHA" : "ENVIAR LINK"}
            </button>
          </>
        )}
        {modo === "entrar" && (
          <button type="button" onClick={() => setModo("esqueci")} className="text-[13px] text-roxo">Esqueci minha senha</button>
        )}
        {(modo === "esqueci" || modo === "enviado") && (
          <button type="button" onClick={() => setModo("entrar")} className="text-[13px] text-roxo">Voltar pro login</button>
        )}
      </form>
    </main>
  );
}
