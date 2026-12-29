"use client";
// Banco e WhatsApp: conexão com o banco (Pluggy/MeuPluggy), fila do que falta nomear, controle de caixa
// (saldo do banco x saldo do app), robô do grupo e o que ele aprendeu.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, CreditCard, FileUp, HelpCircle, Landmark, MessageCircle, RefreshCw, Smartphone, Trash2 } from "lucide-react";
import { useEstado } from "@/lib/ui-estado";
import { dataBR, hoje, reais } from "@/lib/formato";
import { faturaAtual, pagoFatura, saldoConta, totalFatura } from "@/lib/calculos";
import { listaCategorias } from "@/lib/robo";
import { explicarDiferenca, norm, TAG_A_IDENTIFICAR, type Diferenca, type LinhaBanco, type Regra } from "@/lib/conciliacao";
import { textoDoArquivo, textoGenerico } from "@/lib/ofx";
import { useLoja } from "@/lib/store";
import type { Estado, Transacao } from "@/lib/tipos";
import { aplicarExtrato, supabase, syncLigado } from "@/lib/sync";
import { aviso, Botao, Card, cx, Modal, TituloPagina } from "@/components/ui";
import type { ExtratoPDF } from "@/lib/extratoPdf";
import { api, Duvidas, ROTULO_MEIO, type LinhaExtrato, type ResultadoBanco } from "@/components/banco/Duvidas";

interface ContaBanco { id: string; tipo: "BANK" | "CREDIT"; nome: string; numero: string; saldo: number | null; destino: string | null; cursor_em: string | null; atualizado_em: string }
interface StatusRobo { pluggy: boolean; zapbot: boolean; whatsapp: { conectado: boolean; numero?: string; erro?: string }; grupo: string | null; smsUrl?: string | null }

export default function Pagina() {
  const estado = useEstado();
  const [contas, setContas] = useState<ContaBanco[]>([]);
  const [linhas, setLinhas] = useState<LinhaExtrato[]>([]);
  const [fila, setFila] = useState<LinhaExtrato[]>([]);
  const [doBanco, setDoBanco] = useState<(LinhaBanco & { conta_id: string })[]>([]);
  const [regras, setRegras] = useState<(Regra & { usos: number })[]>([]);
  const [itens, setItens] = useState<{ id: string; nome: string; status: string; atualizado_em: string }[]>([]);
  const [status, setStatus] = useState<StatusRobo | null>(null);
  const [ocupado, setOcupado] = useState("");
  const [popup, setPopup] = useState(false); // dúvidas do extrato
  const [previaPdf, setPreviaPdf] = useState<{ arquivo: string; extrato: ExtratoPDF } | null>(null);

  const carregar = useCallback(async () => {
    if (!syncLigado()) return;
    const sb = supabase();
    const [c, l, r, i, f] = await Promise.all([
      sb.from("banco_contas").select("id, tipo, nome, numero, saldo, destino, cursor_em, atualizado_em").order("tipo"),
      sb.from("extrato").select("id, conta_id, data, valor, contraparte, descricao, meio, situacao, acao, respondido_por, dados").order("data", { ascending: false }).limit(120),
      sb.from("regras").select("chave, nome, categoria_id, usos").order("atualizado_em", { ascending: false }),
      sb.from("banco_itens").select("id, nome, status, atualizado_em").not("id", "like", "ofx:%"),
      // a fila inteira, mesmo o que já saiu das 120 últimas
      sb.from("extrato").select("id, conta_id, data, valor, contraparte, descricao, meio, situacao, acao, respondido_por, dados").eq("situacao", "perguntar").order("data").limit(500),
    ]);
    setContas((c.data ?? []) as ContaBanco[]);
    setLinhas((l.data ?? []) as LinhaExtrato[]);
    setFila((f.data ?? []) as LinhaExtrato[]);
    // tudo que veio por arquivo, pra explicar a diferença (o banco de dados devolve de 1.000 em 1.000)
    const tudo: (LinhaBanco & { conta_id: string })[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from("extrato").select("id, conta_id, data, valor, situacao").like("id", "ofx:%").order("id").range(de, de + 999);
      if (error) return setDoBanco([]);
      tudo.push(...((data ?? []) as typeof tudo));
      if ((data ?? []).length < 1000) break;
    }
    setDoBanco(tudo);
    setRegras((r.data ?? []).map((x) => ({ chave: x.chave, nome: x.nome, categoriaId: x.categoria_id, usos: x.usos })));
    setItens(i.data ?? []);
    api("/api/robo").then(setStatus).catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  async function executar(nome: string, f: () => Promise<unknown>, ok?: string) {
    setOcupado(nome);
    let deu = true;
    try {
      await f();
      if (ok) aviso(ok);
      await carregar();
      await aplicarExtrato();
    } catch (e) {
      deu = false;
      aviso((e as Error).message);
    } finally {
      setOcupado("");
    }
    return deu;
  }

  // a importação só lê o arquivo e concilia; o que ficou em dúvida vira pergunta no pop-up
  async function importar(a: File) {
    const bytes = await a.arrayBuffer();
    // PDF (o app do Sicoob no celular só exporta PDF): primeiro mostra a prévia pra conferir
    if (new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") {
      await executar("ofx", async () => {
        const arquivo = paraBase64(bytes);
        const r = await api("/api/banco/pdf", "POST", { arquivo });
        setPreviaPdf({ arquivo, extrato: r.previa });
      });
      return;
    }
    await concluir(() => api("/api/banco/ofx", "POST", { texto: textoDoArquivo(bytes) }));
  }

  async function concluir(enviar: () => Promise<{ semConta: boolean; novas: number; lidas: number }>) {
    let semConta = false;
    const deu = await executar("ofx", async () => {
      const r = await enviar();
      semConta = r.semConta;
      aviso(r.semConta ? "Extrato lido. Escolha embaixo em qual conta ele entra" : r.novas ? `${r.novas} movimentações novas de ${r.lidas}` : "Esse extrato já estava todo aqui");
    });
    if (deu && !semConta) setPopup(true);
    return deu;
  }

  const doArquivo = contas.filter((c) => c.id.startsWith("ofx:") && c.destino && c.saldo != null && c.cursor_em).sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em))[0];
  const resultado: ResultadoBanco | undefined = doArquivo && comparar(estado, doArquivo, doBanco.filter((l) => l.conta_id === doArquivo.id));

  async function conectarBanco() {
    await executar("conectar", async () => {
      const { token } = await api("/api/banco/conectar", "POST");
      const { PluggyConnect } = await import("pluggy-connect-sdk");
      await new Promise<void>((ok, falha) => {
        const pc = new PluggyConnect({
          connectToken: token,
          includeSandbox: process.env.NODE_ENV !== "production",
          onSuccess: async ({ item }: { item: { id: string } }) => {
            try {
              const r = await api("/api/banco/item", "POST", { itemId: item.id });
              aviso(`Banco conectado: ${r.novas} movimentações lidas`);
              ok();
            } catch (e) {
              falha(e);
            }
          },
          onError: (e: { message?: string }) => falha(new Error(e?.message ?? "Não deu pra conectar")),
          onClose: () => ok(),
        });
        pc.init().catch(falha);
      });
    });
  }

  const esperando = linhas.filter((l) => l.situacao === "novo");

  if (!syncLigado()) return <TituloPagina>Banco e WhatsApp</TituloPagina>;

  return (
    <div className="flex flex-col gap-6 pb-10">
      <TituloPagina
        direita={
          itens.length > 0 && (
            <Botao tipo="contorno" desativado={!!ocupado} onClick={() => executar("buscar", () => api("/api/banco/sincronizar", "POST"), "Extrato atualizado")}>
              <span className="flex items-center gap-2"><RefreshCw size={14} className={cx(ocupado === "buscar" && "animate-spin")} /> Buscar agora</span>
            </Botao>
          )
        }
      >
        Banco e WhatsApp
      </TituloPagina>

      <ImportarExtrato
        ultimo={contas.filter((c) => c.id.startsWith("ofx:") && c.cursor_em).map((c) => c.cursor_em!.slice(0, 10)).sort().pop()}
        ocupado={ocupado === "ofx"}
        onArquivo={importar}
      />
      {previaPdf && (
        <PreviaPDF
          extrato={previaPdf.extrato}
          ocupado={ocupado === "ofx"}
          onFechar={() => setPreviaPdf(null)}
          onConfirmar={async () => {
            if (await concluir(() => api("/api/banco/pdf", "POST", { arquivo: previaPdf.arquivo, confirmar: true }))) setPreviaPdf(null);
          }}
        />
      )}

      {/* Fila: o que ficou em dúvida */}
      {fila.length > 0 && (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
          <HelpCircle className="shrink-0 text-roxo" />
          <div className="flex-1">
            <h2 className="text-[16px] font-bold">{fila.length === 1 ? "1 dúvida do extrato" : `${fila.length} dúvidas do extrato`}</h2>
            <p className="text-[13px] text-suave">O GL não reconheceu {fila.length === 1 ? "essa movimentação" : "essas movimentações"}. Responda para o saldo bater com o banco.</p>
          </div>
          <Botao desativado={!!ocupado} onClick={() => setPopup(true)}>Responder agora</Botao>
        </Card>
      )}
      {popup && (
        <Duvidas
          fila={fila}
          contas={contas}
          regras={regras}
          resultado={resultado}
          onAtualizar={async () => void (await executar("fila", async () => undefined))}
          onFechar={() => setPopup(false)}
        />
      )}

      <AIdentificar onFeito={() => executar("identificar", async () => undefined)} />

      {/* Controle de caixa */}
      {contas.length > 0 && (
        <section>
          <h2 className="mb-1 text-[17px] font-bold">Controle de caixa</h2>
          <p className="mb-3 text-[13px] text-suave">Saldo do banco ao lado do saldo do app. Se a diferença não for zero, tem coisa sem lançar (ou lançada a mais).</p>
          <div className="grid gap-3 md:grid-cols-2">
            {contas.map((c) => (
              <CartaoCaixa
                key={c.id}
                conta={c}
                linhas={doBanco.filter((l) => l.conta_id === c.id)}
                esperando={esperando.filter((l) => l.conta_id === c.id).length}
                onDestino={(destino) =>
                  executar("destino", async () => {
                    const { error } = await supabase().from("banco_contas").update({ destino: destino || null }).eq("id", c.id);
                    if (error) throw error;
                    await api("/api/banco/processar", "POST");
                  }, "Conta ligada")
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* Conexões */}
      <section className="grid gap-3 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center gap-3">
            <Landmark className="text-roxo" />
            <h2 className="text-[16px] font-bold">Banco (Open Finance)</h2>
          </div>
          {!status?.pluggy && <p className="text-[13px] text-despesa">Faltam as chaves do Pluggy no servidor.</p>}
          {itens.map((i) => (
            <div key={i.id} className="flex items-center justify-between text-[13.5px]">
              <span>{i.nome || "Banco"} · <span className="text-suave">{i.status === "UPDATED" ? "atualizado" : i.status.toLowerCase()} em {dataBR(i.atualizado_em.slice(0, 10))}</span></span>
            </div>
          ))}
          <p className="text-[12.5px] text-suave">O banco manda as movimentações uma vez por dia. Todo dia às 7h o app busca e o robô pergunta no grupo o que não conhece. Às 20h ele lembra o que falta e, no domingo, manda o fechamento da semana.</p>
          <Botao desativado={!status?.pluggy || !!ocupado} onClick={conectarBanco}>{itens.length ? "Conectar outro banco" : "Conectar banco"}</Botao>
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <div className="flex items-center gap-3">
            <MessageCircle className="text-receita" />
            <h2 className="text-[16px] font-bold">Robô no WhatsApp</h2>
          </div>
          {!status?.zapbot ? (
            <p className="text-[13px] text-despesa">Faltam os dados da conexão do Zapbot no servidor.</p>
          ) : (
            <>
              <p className="text-[13.5px]">
                Número: {status.whatsapp.conectado ? <b className="text-receita">conectado {status.whatsapp.numero && `(${status.whatsapp.numero})`}</b> : <b className="text-despesa">desconectado</b>}
              </p>
              <p className="text-[13.5px]">Grupo: {status.grupo ? <b className="text-receita">ligado</b> : <span className="text-suave">ainda não. Coloque o número do robô no grupo de finanças e mande <b>ativar</b> lá.</span>}</p>
              <div className="flex flex-wrap gap-2">
                <Botao tipo="contorno" desativado={!!ocupado} onClick={() => executar("webhook", () => api("/api/robo", "POST", { acao: "webhook" }), "Robô ligado ao app")}>Ligar o robô</Botao>
                {status.grupo && <Botao tipo="texto" desativado={!!ocupado} onClick={() => executar("perguntar", () => api("/api/robo", "POST", { acao: "perguntar" }), "Pergunta enviada no grupo")}>Repetir pergunta</Botao>}
                {status.grupo && <Botao tipo="texto" desativado={!!ocupado} onClick={() => executar("fechamento", () => api("/api/robo", "POST", { acao: "fechamento" }), "Fechamento enviado no grupo")}>Mandar fechamento</Botao>}
              </div>
            </>
          )}
        </Card>
      </section>

      {status?.smsUrl && <AtalhoSms url={status.smsUrl} />}

      {/* Últimas do extrato */}
      {linhas.length > 0 && <UltimasDoExtrato linhas={linhas} contas={contas} />}

      {/* Regras aprendidas */}
      {regras.length > 0 && (
        <section>
          <h2 className="mb-1 text-[17px] font-bold">O que o robô aprendeu</h2>
          <p className="mb-3 text-[13px] text-suave">Quando vier de novo, ele lança sozinho com esse nome e categoria. Apague pra ele voltar a perguntar.</p>
          <Card className="divide-y divide-linha">
            {regras.map((r) => (
              <div key={r.chave} className="flex items-center gap-3 px-5 py-3 text-[13.5px]">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.nome} <span className="font-normal text-suave">· {estado.categorias.find((c) => c.id === r.categoriaId)?.nome ?? "sem categoria"}</span></p>
                  <p className="truncate text-[12px] text-suave">{r.chave.replace(/^doc:/, "CPF/CNPJ ").replace(/^nome:/, "")} · {r.usos}x</p>
                </div>
                <button
                  title="Apagar regra"
                  className="text-suave hover:text-despesa"
                  onClick={() => executar("regra", async () => {
                    const { error } = await supabase().from("regras").delete().eq("chave", r.chave);
                    if (error) throw error;
                  }, "Regra apagada")}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

/** Saldo do banco × saldo do app na data do extrato importado. */
function comparar(estado: Estado, conta: ContaBanco, linhas: LinhaBanco[]): ResultadoBanco {
  const em = conta.cursor_em!.slice(0, 10);
  const d = explicarDiferenca(estado, conta.destino!, conta.saldo!, em, linhas);
  return { em, banco: conta.saldo!, app: d?.app ?? saldoConta(estado, conta.destino!, em, false) };
}

function CartaoCaixa({ conta, linhas, esperando, onDestino }: { conta: ContaBanco; linhas: LinhaBanco[]; esperando: number; onDestino: (id: string) => void }) {
  const estado = useEstado();
  const cartao = estado.cartoes.find((c) => c.id === conta.destino);
  // extrato por arquivo: compara na data do arquivo
  const saldoEm = conta.id.startsWith("ofx:") ? conta.cursor_em?.slice(0, 10) : undefined;
  let noApp: number | null = null;
  if (conta.destino && cartao) {
    const f = faturaAtual(estado, cartao);
    noApp = totalFatura(estado, cartao.id, f) - pagoFatura(estado, cartao.id, f);
  } else if (conta.destino) noApp = saldoConta(estado, conta.destino, saldoEm ?? hoje(), false);
  const noBanco = conta.saldo;
  const explica = saldoEm && conta.destino && !cartao && noBanco != null ? explicarDiferenca(estado, conta.destino, noBanco, saldoEm, linhas) : null;
  if (explica) noApp = explica.app;
  const diferenca = noApp != null && noBanco != null ? noBanco - noApp : null;
  const opcoes = conta.tipo === "CREDIT" ? estado.cartoes.filter((c) => !c.arquivado) : estado.contas.filter((c) => !c.arquivada);

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-3">
        {conta.tipo === "CREDIT" ? <CreditCard className="text-cartao" /> : <Landmark className="text-roxo" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{conta.nome}</p>
          <p className="text-[12px] text-suave">{conta.numero && `${conta.numero} · `}{saldoEm ? `saldo de ${dataBR(saldoEm)}` : `atualizado em ${dataBR(conta.atualizado_em.slice(0, 10))}`}</p>
        </div>
      </div>
      <label className="flex items-center gap-2 text-[13px]">
        <span className="shrink-0 text-suave">Lançar em</span>
        <select value={conta.destino ?? ""} onChange={(e) => onDestino(e.target.value)} className="h-9 min-w-0 flex-1 rounded-full border border-linha bg-transparent px-3 outline-none focus:border-roxo">
          <option value="">Escolha…</option>
          {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
      </label>
      {!conta.destino ? (
        <p className="text-[13px] text-despesa">Escolha onde essa conta entra no app{esperando ? `: ${esperando} movimentações esperando` : ""}.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="text-[11.5px] text-suave">{conta.tipo === "CREDIT" ? "Fatura no banco" : "No banco"}</p><p className="font-bold">{noBanco != null ? reais(noBanco) : "—"}</p></div>
          <div><p className="text-[11.5px] text-suave">{conta.tipo === "CREDIT" ? "Fatura no app" : "No app"}</p><p className="font-bold">{noApp != null ? reais(noApp) : "—"}</p></div>
          <div>
            <p className="text-[11.5px] text-suave">Diferença</p>
            {diferenca === 0 ? <p className="font-bold text-receita">Bate ✓</p> : <p className="font-bold text-despesa">{diferenca != null ? reais(diferenca) : "—"}</p>}
          </div>
        </div>
      )}
      {explica && conta.destino && <OndeEstaADiferenca d={explica} contaId={conta.destino} />}
    </Card>
  );
}

const comSinal = (v: number) => (v > 0 ? "+" : "") + reais(v);

function LinhaDiferenca({ rotulo, valor }: { rotulo: string; valor: number }) {
  return <div className="flex items-baseline justify-between gap-3"><span>{rotulo}</span><b className="shrink-0">{comSinal(valor)}</b></div>;
}

function OndeEstaADiferenca({ d, contaId }: { d: Diferenca; contaId: string }) {
  const contaApp = useEstado().contas.find((c) => c.id === contaId);
  const { removerTransacao, removerPagamento, salvarConta } = useLoja.getState();
  const [aberto, setAberto] = useState(false);
  if (d.total === 0 && !d.soNoApp.length && !d.faltaNomear.n && !d.naoLancadas.n) return null;
  const efeito = -d.soNoApp.reduce((s, x) => s + x.efeito, 0);
  const pendente = d.faltaNomear.n + d.naoLancadas.n + d.soNoApp.length > 0;
  return (
    <div className="flex flex-col gap-2 border-t border-linha pt-3 text-[13px]">
      <p className="font-bold">Onde está a diferença</p>
      {d.faltaNomear.n > 0 && <LinhaDiferenca rotulo={`No banco, falta nomear (${d.faltaNomear.n})`} valor={d.faltaNomear.valor} />}
      {d.naoLancadas.n > 0 && <LinhaDiferenca rotulo={`No banco, marcadas pra não lançar (${d.naoLancadas.n})`} valor={d.naoLancadas.valor} />}
      {d.soNoApp.length > 0 && (
        <>
          <LinhaDiferenca rotulo={`No app, mas não no banco (${d.soNoApp.length})`} valor={efeito} />
          <button className="self-start font-bold text-roxo" onClick={() => setAberto(!aberto)}>{aberto ? "Esconder" : "Ver quais são"}</button>
          {aberto && (
            <div className="divide-y divide-linha rounded-xl border border-linha">
              {d.soNoApp.map((x) => (
                <div key={x.id} className="flex items-center gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{x.nome || "Sem nome"}</p><p className="text-[12px] text-suave">{dataBR(x.data)}</p></div>
                  <b className="shrink-0">{comSinal(x.efeito)}</b>
                  <button title="Apagar do app" className="shrink-0 p-1 text-suave hover:text-despesa" onClick={() => {
                    if (!window.confirm(`Apagar "${x.nome}" de ${dataBR(x.data)} do app?`)) return;
                    if (x.fatura) removerPagamento(x.id);
                    else removerTransacao(x.id, "esta");
                  }}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {d.deAntes !== 0 && <LinhaDiferenca rotulo={`Já vinha de antes de ${dataBR(d.inicio)}`} valor={d.deAntes} />}
      {d.deAntes !== 0 && contaApp && (pendente ? (
        <p className="text-[12px] text-suave">Resolva primeiro as linhas de cima. O que sobrar de antes do extrato dá pra acertar no fim.</p>
      ) : (
        <div className="self-start"><Botao tipo="contorno" onClick={() => {
          if (window.confirm(`Mudar o saldo inicial da conta em ${comSinal(d.deAntes)}? O saldo do app passa a ser igual ao do banco, e os saldos dos meses antigos mudam junto.`))
            salvarConta({ ...contaApp, saldoInicial: contaApp.saldoInicial + d.deAntes });
        }}>Acertar saldo inicial</Botao></div>
      ))}
    </div>
  );
}

const SITUACAO: Record<string, { rotulo: string; cor: string }> = {
  perguntar: { rotulo: "Falta nomear", cor: "#ff9800" },
  novo: { rotulo: "Esperando conta", cor: "#9e9e9e" },
  ignorado: { rotulo: "Não lançado", cor: "#9e9e9e" },
  vincular: { rotulo: "Conciliado", cor: "#4caf50" },
  lancar: { rotulo: "Lançado", cor: "#6515dd" },
  fatura: { rotulo: "Pagou a fatura", cor: "#00796b" },
  transferencia: { rotulo: "Transferência", cor: "#2962ff" },
};

function UltimasDoExtrato({ linhas, contas }: { linhas: LinhaExtrato[]; contas: ContaBanco[] }) {
  const [todas, setTodas] = useState(false);
  const lista = todas ? linhas : linhas.slice(0, 15);
  return (
    <section>
      <h2 className="mb-3 text-[17px] font-bold">Últimas do extrato</h2>
      <Card className="divide-y divide-linha">
        {lista.map((l) => {
          const s = SITUACAO[l.situacao === "pronto" ? (l.acao?.tipo ?? "lancar") : l.situacao] ?? SITUACAO.novo;
          return (
            <div key={l.id} className="flex items-center gap-3 px-5 py-3 text-[13.5px]">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{l.acao?.nome ?? (l.contraparte || l.descricao)}</p>
                <p className="truncate text-[12px] text-suave">
                  {dataBR(l.data)} · {ROTULO_MEIO[l.meio] ?? ""} · {contas.find((c) => c.id === l.conta_id)?.nome}
                  {l.respondido_por ? ` · por ${l.respondido_por}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={cx("font-bold", l.valor > 0 ? "text-receita" : "text-texto")}>{reais(l.valor)}</p>
                <p className="text-[11.5px] font-medium" style={{ color: s.cor }}>{s.rotulo}</p>
              </div>
            </div>
          );
        })}
      </Card>
      {linhas.length > 15 && (
        <button onClick={() => setTodas((t) => !t)} className="mt-2 text-[13px] text-roxo">{todas ? "Mostrar menos" : `Ver todas (${linhas.length})`}</button>
      )}
    </section>
  );
}

function AIdentificar({ onFeito }: { onFeito: () => void }) {
  const estado = useEstado();
  const tag = estado.tags.find((t) => norm(t.nome) === norm(TAG_A_IDENTIFICAR));
  const lista = tag ? estado.transacoes.filter((t) => t.tags.includes(tag.id)).sort((a, b) => b.data.localeCompare(a.data)) : [];
  if (!tag || !lista.length) return null;
  return (
    <section>
      <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold"><HelpCircle size={18} className="text-roxo" /> A identificar <span className="text-roxo">({lista.length})</span></h2>
      <p className="mb-3 text-[13px] text-suave">Já estão lançadas (o saldo bate), só falta o nome e a categoria. Quando lembrar, preencha aqui.</p>
      <div className="flex flex-col gap-3">
        {lista.map((t) => <ItemIdentificar key={t.id} t={t} tagId={tag.id} onFeito={onFeito} />)}
      </div>
    </section>
  );
}

function ItemIdentificar({ t, tagId, onFeito }: { t: Transacao; tagId: string; onFeito: () => void }) {
  const estado = useEstado();
  const editar = useLoja((s) => s.editarTransacao);
  const receita = t.tipo === "receita";
  const lista = useMemo(() => listaCategorias(estado, receita), [estado, receita]);
  const [nome, setNome] = useState(t.descricao);
  const [cat, setCat] = useState(t.categoriaId ?? "");
  const [aprender, setAprender] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const onde = t.cartaoId ? estado.cartoes.find((c) => c.id === t.cartaoId)?.nome : estado.contas.find((c) => c.id === t.contaId)?.nome;

  async function salvar() {
    setOcupado(true);
    try {
      editar(t.id, { descricao: nome.trim(), categoriaId: cat || undefined, tags: t.tags.filter((x) => x !== tagId) }, "esta");
      if (aprender && t.bancoId) await api("/api/banco/regra", "POST", { bancoId: t.bancoId, nome: nome.trim(), categoriaId: cat }).catch(() => undefined);
      aviso("Identificado");
      onFeito();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{t.descricao}</p>
          <p className="text-[12.5px] text-suave">{dataBR(t.data)} · {onde ?? "Conta"}</p>
        </div>
        <p className={cx("shrink-0 font-bold", receita ? "text-receita" : "text-despesa")}>{reais(t.valor)}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome" className="h-10 w-full shrink-0 rounded-full sm:w-auto sm:flex-1 sm:shrink border border-linha bg-transparent px-4 text-[14px] outline-none focus:border-roxo" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 w-full shrink-0 rounded-full sm:w-auto sm:flex-1 sm:shrink border border-linha bg-transparent px-3 text-[14px] outline-none focus:border-roxo">
          <option value="">Categoria…</option>
          {lista.map((c) => <option key={c.id} value={c.id}>{c.n} · {c.nome}</option>)}
        </select>
      </div>
      <div className="flex items-center justify-between gap-2">
        {t.bancoId && !t.bancoId.startsWith("sms:") && !textoGenerico(t.descricao.replace(/^A identificar · /, "")) ? (
          <label className="flex items-center gap-2 text-[12.5px] text-suave">
            <input type="checkbox" checked={aprender} onChange={(e) => setAprender(e.target.checked)} /> Lançar sozinho da próxima vez
          </label>
        ) : <span />}
        <Botao desativado={ocupado || !nome.trim() || !cat} onClick={salvar}><span className="flex items-center gap-1.5"><Check size={14} /> Salvar</span></Botao>
      </div>
    </Card>
  );
}

function AtalhoSms({ url }: { url: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Card className="flex flex-col gap-3 p-5">
      <button className="flex items-center gap-3 text-left" onClick={() => setAberto(!aberto)}>
        <Smartphone className="text-roxo" />
        <div className="flex-1">
          <h2 className="text-[16px] font-bold">Pergunta na hora da compra (iPhone)</h2>
          <p className="text-[12.5px] text-suave">O SMS do banco chega, o robô pergunta no grupo na mesma hora. {aberto ? "" : "Toque pra ver como ligar."}</p>
        </div>
      </button>
      {aberto && (
        <>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13.5px]">
            <li>No app do seu banco, ligue os <b>alertas por SMS</b> de compras e Pix.</li>
            <li>No iPhone, abra <b>Atalhos</b> → <b>Automação</b> → <b>Nova automação</b> → <b>Mensagem</b>.</li>
            <li>Em <b>Remetente</b>, escolha o número que manda o SMS do banco. Marque <b>Executar imediatamente</b>.</li>
            <li>Adicione a ação <b>Obter conteúdo do URL</b> e cole o link abaixo.</li>
            <li>Toque em <b>Mostrar mais</b>: Método <b>POST</b>, Corpo da solicitação <b>JSON</b>, campo <b>texto</b> = variável <b>Mensagem</b> (o conteúdo do SMS).</li>
            <li>Pronto. Quando o extrato do dia seguinte chegar, o app troca o lançamento do SMS pelo do banco, sem duplicar.</li>
          </ol>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-full border border-linha px-4 py-2 text-[12px]">{url.replace(/t=.*/, "t=••••••")}</code>
            <Botao tipo="contorno" onClick={() => navigator.clipboard.writeText(url).then(() => aviso("Link copiado"))}><span className="flex items-center gap-1.5"><Copy size={14} /> Copiar</span></Botao>
          </div>
          <p className="text-[12px] text-suave">Esse link é secreto: não mande pra ninguém fora da casa. Cada pessoa da casa faz a automação no próprio iPhone.</p>
        </>
      )}
    </Card>
  );
}

function ImportarExtrato({ ultimo, ocupado, onArquivo }: { ultimo?: string; ocupado: boolean; onArquivo: (f: File) => void }) {
  return (
    <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
      <FileUp className="shrink-0 text-roxo" />
      <div className="flex-1">
        <h2 className="text-[16px] font-bold">Importar extrato (OFX ou PDF)</h2>
        <p className="text-[12.5px] text-suave">
          Uma vez por semana, baixe o extrato da conta em OFX (internet banking) ou em PDF (app do Sicoob no celular) e escolha o arquivo aqui. Pode repetir dias: o que já entrou não duplica.
          {ultimo ? ` Último extrato até ${dataBR(ultimo)}.` : ""}
        </p>
      </div>
      {/* sem "accept": no iPhone ele deixa o .ofx apagado na lista */}
      <label className={cx("shrink-0 cursor-pointer rounded-full bg-roxo px-5 py-2.5 text-center text-[13.5px] font-bold text-white", ocupado && "pointer-events-none opacity-60")}>
        {ocupado ? "Importando…" : "Escolher arquivo"}
        <input type="file" className="sr-only" disabled={ocupado} onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onArquivo(f);
        }} />
      </label>
    </Card>
  );
}

function paraBase64(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function PreviaPDF({ extrato, ocupado, onFechar, onConfirmar }: { extrato: ExtratoPDF; ocupado: boolean; onFechar: () => void; onConfirmar: () => void }) {
  const movs = [...extrato.movs].reverse();
  const entrou = movs.filter((m) => m.valor > 0).reduce((s, m) => s + m.valor, 0);
  const saiu = movs.filter((m) => m.valor < 0).reduce((s, m) => s + m.valor, 0);
  return (
    <Modal
      aberto
      largura={560}
      titulo="Conferir extrato"
      onFechar={onFechar}
      rodape={
        <>
          <Botao tipo="texto" desativado={ocupado} onClick={onFechar}>Cancelar</Botao>
          <Botao desativado={ocupado} onClick={onConfirmar}>{ocupado ? "Importando…" : `Importar ${movs.length}`}</Botao>
        </>
      }
    >
      <p className="mb-3 text-[13px] text-suave">
        {extrato.banco} · conta {extrato.conta} · de {dataBR(extrato.periodo.de)} a {dataBR(extrato.periodo.ate)}.
        {extrato.saldo != null && extrato.saldoEm ? ` Saldo em ${dataBR(extrato.saldoEm)}: ${reais(extrato.saldo)}.` : ""} O que já entrou antes não duplica.
      </p>
      <div className="mb-3 flex gap-4 text-[13px]">
        <span>Entrou <b className="text-emerald-600">{reais(entrou)}</b></span>
        <span>Saiu <b className="text-red-600">{reais(-saiu)}</b></span>
      </div>
      <ul className="divide-y divide-linha rounded-[14px] border border-linha">
        {movs.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
            <span className="w-11 shrink-0 text-suave">{dataBR(m.data).slice(0, 5)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{m.contraparte}</span>
              {m.contraparte !== m.descricao && <span className="block truncate text-[11.5px] text-suave">{m.descricao.split(" · ")[0]}</span>}
            </span>
            <span className={cx("shrink-0 font-bold", m.valor < 0 ? "text-red-600" : "text-emerald-600")}>{reais(m.valor)}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
