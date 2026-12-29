"use client";
// Tela "Importar dados": OFX do banco, CSV (Excel ou exportação do GL Finanças), prévia editável e backup JSON.
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Download, FileSpreadsheet, Landmark, Upload } from "lucide-react";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { dataBR, reais } from "@/lib/formato";
import { exportarBackup, lerCSV, lerOFX } from "@/lib/importar";
import type { Estado } from "@/lib/tipos";
import { aviso, Botao, Card, Confirmar, cx } from "@/components/ui";
import { montarImportacao, prepararPrevia, validarBackup, type LinhaPrevia } from "./logica";

function lerArquivo(f: File): Promise<string> {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => erro(r.error);
    r.readAsText(f);
  });
}

function BotaoTopo({ children, icone, onClick }: { children: React.ReactNode; icone: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full bg-superficie px-4 py-2 text-[11.5px] font-bold uppercase text-roxo sombra hover:brightness-95"
    >
      {icone} {children}
    </button>
  );
}

const selectCls = "w-full max-w-[200px] rounded-lg border border-linha bg-superficie px-2 py-1.5 text-[12.5px] outline-none focus:border-roxo";

export function TelaImportar() {
  const router = useRouter();
  const e = useEstado();
  const ofx = useRef<HTMLInputElement>(null);
  const csv = useRef<HTMLInputElement>(null);
  const backup = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<LinhaPrevia[]>([]);
  const [arquivo, setArquivo] = useState("");
  const [restaurar, setRestaurar] = useState<Estado | null>(null);

  const contaPadrao = e.contas.find((c) => !c.arquivada)?.id ?? "";

  async function carregar(f: File | undefined, tipo: "ofx" | "csv") {
    if (!f) return;
    try {
      const texto = await lerArquivo(f);
      const linhas = tipo === "ofx" ? lerOFX(texto) : lerCSV(texto);
      if (!linhas.length) {
        aviso("Não encontramos transações nesse arquivo.");
        return;
      }
      setPrevia(prepararPrevia(e, linhas, contaPadrao));
      setArquivo(f.name);
    } catch {
      aviso("Não foi possível ler o arquivo.");
    }
  }

  async function carregarBackup(f: File | undefined) {
    if (!f) return;
    try {
      const json = JSON.parse(await lerArquivo(f));
      if (!validarBackup(json)) {
        aviso("Esse arquivo não é um backup do GL Finanças.");
        return;
      }
      setRestaurar(json);
    } catch {
      aviso("Não foi possível ler o backup.");
    }
  }

  const set = (chave: string, p: Partial<LinhaPrevia>) => setPrevia((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...p } : l)));
  const marcadas = previa.filter((l) => l.marcada && l.destino);
  const duplicadas = previa.filter((l) => l.duplicada).length;

  function importar() {
    const ts = montarImportacao(e, previa);
    if (!ts.length) return;
    useLoja.getState().addTransacoes(ts);
    aviso(`${ts.length} ${ts.length === 1 ? "transação importada" : "transações importadas"} com sucesso.`);
    setPrevia([]);
    setArquivo("");
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button aria-label="Voltar" onClick={() => router.back()} className="rounded-full p-1 text-suave hover:bg-black/5">
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-[20px] font-bold">Importar dados</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <BotaoTopo icone={<Landmark size={14} />} onClick={() => ofx.current?.click()}>
            Importar dados do banco
          </BotaoTopo>
          <BotaoTopo icone={<FileSpreadsheet size={14} />} onClick={() => csv.current?.click()}>
            Importar dados do Excel
          </BotaoTopo>
        </div>
      </div>

      <input
        ref={ofx}
        type="file"
        accept=".ofx,.OFX"
        className="hidden"
        onChange={(ev) => {
          carregar(ev.target.files?.[0], "ofx");
          ev.target.value = "";
        }}
      />
      <input
        ref={csv}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(ev) => {
          carregar(ev.target.files?.[0], "csv");
          ev.target.value = "";
        }}
      />

      <div className="mx-auto max-w-[1100px] space-y-6">
        {previa.length === 0 ? (
          <Card className="px-6 py-4 text-center text-[14px] font-medium">Não existem dados a serem importados</Card>
        ) : (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
              <div>
                <h2 className="text-[16px] font-bold">Prévia da importação</h2>
                <p className="text-[12.5px] text-suave">
                  {arquivo} · {previa.length} {previa.length === 1 ? "linha" : "linhas"}. Escolha a conta (ou cartão) e a categoria de cada uma.
                </p>
              </div>
              <label className="flex items-center gap-2 whitespace-nowrap text-[12.5px]">
                Aplicar a todas:
                <select
                  className={selectCls}
                  value=""
                  onChange={(ev) => {
                    const v = ev.target.value;
                    if (!v) return;
                    const ehCartao = e.cartoes.some((c) => c.id === v);
                    setPrevia((ls) => ls.map((l) => (l.contaDestinoId || (ehCartao && l.valor > 0) ? l : { ...l, destino: v })));
                  }}
                >
                  <option value="">Escolher conta…</option>
                  <OpcoesDestino e={e} despesa />
                </select>
              </label>
            </div>
            {duplicadas > 0 && (
              <div className="mx-6 mb-3 flex items-center gap-2 rounded-xl bg-[#FFF8E1] px-4 py-2 text-[12.5px] text-[#6d4c00]">
                <AlertTriangle size={15} className="text-[#F9A825]" />
                {duplicadas} {duplicadas === 1 ? "linha parece já existir" : "linhas parecem já existir"} (mesma data, valor e descrição) e{" "}
                {duplicadas === 1 ? "ficou desmarcada" : "ficaram desmarcadas"}.
              </div>
            )}
            <TabelaPrevia e={e} previa={previa} set={set} setPrevia={setPrevia} />
            <div className="flex items-center justify-between gap-3 px-6 py-4">
              <Botao tipo="texto" onClick={() => setPrevia([])}>Cancelar</Botao>
              <Botao desativado={!marcadas.length} onClick={importar}>
                Importar {marcadas.length} {marcadas.length === 1 ? "transação" : "transações"}
              </Botao>
            </div>
          </Card>
        )}

        <Card className="px-6 py-5">
          <h2 className="text-[16px] font-bold">Backup</h2>
          <p className="mt-1 text-[13px] text-suave">
            Baixe uma cópia de tudo (contas, cartões, categorias, transações, planejamento e objetivos) ou restaure uma cópia salva.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Botao onClick={() => exportarBackup(e)}>
              <span className="inline-flex items-center gap-2">
                <Download size={15} /> Baixar backup completo (JSON)
              </span>
            </Botao>
            <Botao tipo="contorno" onClick={() => backup.current?.click()}>
              <span className="inline-flex items-center gap-2">
                <Upload size={15} /> Restaurar backup
              </span>
            </Botao>
          </div>
          <input
            ref={backup}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(ev) => {
              carregarBackup(ev.target.files?.[0]);
              ev.target.value = "";
            }}
          />
        </Card>
      </div>

      <Confirmar
        aberto={!!restaurar}
        titulo="Restaurar backup"
        rotulo="Restaurar"
        onFechar={() => setRestaurar(null)}
        onConfirmar={() => {
          if (!restaurar) return;
          const atual = useLoja.getState();
          useLoja.getState().substituirEstado({
            ...restaurar,
            filtrosSalvos: Array.isArray(restaurar.filtrosSalvos) ? restaurar.filtrosSalvos : [],
            preferencias: { ...atual.preferencias, ...restaurar.preferencias },
          });
          aviso("Backup restaurado com sucesso.");
        }}
      >
        {restaurar && (
          <>
            Todos os dados atuais serão trocados pelos do backup ({restaurar.transacoes.length} transações, {restaurar.contas.length} contas,{" "}
            {restaurar.cartoes.length} cartões). Isso não pode ser desfeito. Se quiser, baixe um backup antes.
          </>
        )}
      </Confirmar>
    </div>
  );
}

function OpcoesDestino({ e, despesa }: { e: Estado; despesa: boolean }) {
  return (
    <>
      <optgroup label="Contas">
        {e.contas
          .filter((c) => !c.arquivada)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
      </optgroup>
      {despesa && e.cartoes.some((c) => !c.arquivado) && (
        <optgroup label="Cartões de crédito">
          {e.cartoes
            .filter((c) => !c.arquivado)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
        </optgroup>
      )}
    </>
  );
}

function TabelaPrevia({
  e, previa, set, setPrevia,
}: {
  e: Estado;
  previa: LinhaPrevia[];
  set: (chave: string, p: Partial<LinhaPrevia>) => void;
  setPrevia: React.Dispatch<React.SetStateAction<LinhaPrevia[]>>;
}) {
  const cats = useMemo(
    () => ({
      despesa: e.categorias.filter((c) => c.tipo === "despesa" && !c.arquivada).sort((a, b) => a.nome.localeCompare(b.nome)),
      receita: e.categorias.filter((c) => c.tipo === "receita" && !c.arquivada).sort((a, b) => a.nome.localeCompare(b.nome)),
    }),
    [e.categorias],
  );
  const tudo = previa.every((l) => l.marcada);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className="bg-cabecalho text-left text-[12.5px]">
          <tr className="h-[46px]">
            <th className="w-[52px] pl-6 font-medium">
              <input
                type="checkbox"
                aria-label="Marcar todas"
                checked={tudo}
                onChange={(ev) => setPrevia((ls) => ls.map((l) => ({ ...l, marcada: ev.target.checked })))}
                className="h-4 w-4 accent-[#6515DD]"
              />
            </th>
            <th className="w-[100px] font-medium">Data</th>
            <th className="font-medium">Descrição</th>
            <th className="font-medium">Conta</th>
            <th className="font-medium">Categoria</th>
            <th className="pr-6 text-right font-medium">Valor</th>
          </tr>
        </thead>
        <tbody>
          {previa.map((l) => {
            const despesa = l.valor < 0;
            const lista = despesa ? cats.despesa : cats.receita;
            return (
              <tr key={l.chave} className={cx("border-t border-linha", !l.marcada && "opacity-50")}>
                <td className="py-2.5 pl-6">
                  <input type="checkbox" aria-label="Importar esta linha" checked={l.marcada} onChange={(ev) => set(l.chave, { marcada: ev.target.checked })} className="h-4 w-4 accent-[#6515DD]" />
                </td>
                <td className="py-2.5">{dataBR(l.data)}</td>
                <td className="max-w-[260px] py-2.5">
                  <div className="truncate">{l.descricao || "Sem descrição"}</div>
                  {l.duplicada && <span className="text-[11px] text-[#b17d00]">Parece duplicada</span>}
                </td>
                <td className="py-2.5 pr-3">
                  <select className={selectCls} value={l.destino} onChange={(ev) => set(l.chave, { destino: ev.target.value })}>
                    <option value="" disabled>
                      Escolher…
                    </option>
                    <OpcoesDestino e={e} despesa={despesa} />
                  </select>
                  {l.contaDestinoId && (
                    <div className="mt-0.5 text-[11px] text-azul">→ {e.contas.find((c) => c.id === l.contaDestinoId)?.nome} (transferência)</div>
                  )}
                </td>
                <td className="py-2.5 pr-3">
                  {l.contaDestinoId ? (
                    <span className="text-suave">—</span>
                  ) : (
                    <select className={selectCls} value={l.categoriaId} onChange={(ev) => set(l.chave, { categoriaId: ev.target.value })}>
                      <option value="">Sem categoria</option>
                      {lista.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
                <td className="whitespace-nowrap py-2.5 pr-6 text-right" style={{ color: l.contaDestinoId ? "#2962FF" : despesa ? "#F44336" : "#4CAF50" }}>
                  {despesa ? "−" : ""}
                  {reais(Math.abs(l.valor))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
