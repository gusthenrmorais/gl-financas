"use client";
// Abas da tela de Configurações: Preferências, Dashboard e Dados e backup.
import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, Download, Trash2, Upload } from "lucide-react";
import { AtivarNotificacoes } from "@/components/notificacoes/AtivarNotificacoes";
import type { CardDashboard, Estado, Preferencias } from "@/lib/tipos";
import { useLoja } from "@/lib/store";
import { useEstado } from "@/lib/ui-estado";
import { exportarBackup } from "@/lib/importar";
import { estadoInicial } from "@/lib/inicial";
import { aviso, Botao, Card, Confirmar } from "@/components/ui";
import { Caixa } from "./comum";

export const CARDS_ESQUERDA: { id: CardDashboard; texto: string }[] = [
  { id: "despesasCategoria", texto: "Mostrar gráfico de despesas por categoria?" },
  { id: "frequenciaGastos", texto: "Mostrar gráfico de frequência de gastos?" },
  { id: "balancoMensal", texto: "Mostrar gráfico do balanço mensal?" },
  { id: "pendentes", texto: "Mostrar transações pendentes?" },
  { id: "orcamento", texto: "Mostrar resumo do orçamento do mês atual?" },
  { id: "favoritas", texto: "Mostrar transações favoritas?" },
  { id: "calendario", texto: "Mostrar calendário de Movimentações?" },
  { id: "contas", texto: "Mostrar minhas contas?" },
];

export const CARDS_DIREITA: { id: CardDashboard; texto: string }[] = [
  { id: "receitasCategoria", texto: "Mostrar gráfico de receitas por categoria?" },
  { id: "balancoSemestral", texto: "Mostrar gráfico do balanço semestral?" },
  { id: "balancoTrimestral", texto: "Mostrar gráfico do balanço trimestral?" },
  { id: "cartoes", texto: "Mostrar informações de cartão de crédito?" },
  { id: "objetivos", texto: "Mostrar seus objetivos?" },
  { id: "economia", texto: "Mostrar informações da economia no mês atual?" },
  { id: "perfil", texto: "Mostrar informações de perfil?" },
];

function CampoSelect({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11.5px] text-suave">{rotulo}</span>
      <div className="relative flex items-center border-b-[1.5px] border-linha py-1.5">{children}</div>
    </label>
  );
}

export function AbaPreferencias() {
  const preferencias = useLoja((s) => s.preferencias);
  const setPreferencias = useLoja((s) => s.setPreferencias);
  const [nome, setNome] = useState(preferencias.nomeUsuario);
  const [tema, setTema] = useState<Preferencias["tema"]>(preferencias.tema);

  return (
    <div className="space-y-4">
    <AtivarNotificacoes />
    <Card className="p-6">
      <div className="grid gap-x-14 gap-y-6 md:grid-cols-2">
        <CampoSelect rotulo="Nome exibido">
          <input value={nome} onChange={(e) => setNome(e.target.value)} className="w-full bg-transparent text-[15px] font-medium outline-none" />
        </CampoSelect>
        <div className="hidden md:block" />
        <CampoSelect rotulo="Idioma">
          <span className="flex-1 text-[15px] font-medium">Português Brasil</span>
          <ChevronDown size={16} className="text-suave" />
        </CampoSelect>
        <CampoSelect rotulo="Moeda">
          <span className="flex-1 text-[15px] font-medium">Brasil (R$)</span>
          <ChevronDown size={16} className="text-suave" />
        </CampoSelect>
        <CampoSelect rotulo="Aparência">
          <select
            value={tema}
            onChange={(e) => setTema(e.target.value as Preferencias["tema"])}
            className="w-full appearance-none bg-transparent text-[15px] font-medium outline-none"
          >
            <option value="claro">Modo claro</option>
            <option value="escuro">Modo escuro</option>
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute right-0 text-suave" />
        </CampoSelect>
      </div>
      <div className="mt-10 flex justify-end">
        <Botao
          desativado={!nome.trim()}
          onClick={() => {
            setPreferencias({ nomeUsuario: nome.trim(), tema });
            aviso("Preferências salvas");
          }}
        >
          Salvar alterações
        </Botao>
      </div>
    </Card>
    </div>
  );
}

function Coluna({ titulo, opcoes, marcados, onTroca }: { titulo: string; opcoes: typeof CARDS_ESQUERDA; marcados: CardDashboard[]; onTroca: (id: CardDashboard) => void }) {
  return (
    <div>
      <p className="mb-4 text-center text-[13px] text-suave">{titulo}</p>
      <div className="flex flex-col gap-3">
        {opcoes.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onTroca(o.id)}
            className="flex items-center gap-3 rounded-full bg-superficie px-5 py-3.5 text-left text-[13px] sombra hover:brightness-[0.98]"
          >
            <Caixa marcada={marcados.includes(o.id)} />
            {o.texto}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AbaDashboard() {
  const preferencias = useLoja((s) => s.preferencias);
  const setPreferencias = useLoja((s) => s.setPreferencias);
  const [esq, setEsq] = useState<CardDashboard[]>(preferencias.cardsEsquerda);
  const [dir, setDir] = useState<CardDashboard[]>(preferencias.cardsDireita);

  // mantém a ordem da lista oficial
  const alternar = (lista: CardDashboard[], id: CardDashboard, ordem: { id: CardDashboard }[]) => {
    const nova = lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id];
    return ordem.map((o) => o.id).filter((x) => nova.includes(x));
  };

  return (
    <Card className="p-6">
      <h2 className="mb-5 text-[16px] font-bold">Quais cards você deseja que apareça no dashboard?</h2>
      <div className="grid gap-6 md:grid-cols-2">
        <Coluna titulo="Cards da esquerda" opcoes={CARDS_ESQUERDA} marcados={esq} onTroca={(id) => setEsq((l) => alternar(l, id, CARDS_ESQUERDA))} />
        <Coluna titulo="Cards da direita" opcoes={CARDS_DIREITA} marcados={dir} onTroca={(id) => setDir((l) => alternar(l, id, CARDS_DIREITA))} />
      </div>
      <div className="mt-8 flex justify-end">
        <Botao
          onClick={() => {
            setPreferencias({ cardsEsquerda: esq, cardsDireita: dir });
            aviso("Dashboard atualizado");
          }}
        >
          Salvar
        </Botao>
      </div>
    </Card>
  );
}

/** Confere se o JSON parece um backup do GL Finanças e completa o que faltar. */
function lerBackup(texto: string): Estado | null {
  try {
    const d = JSON.parse(texto);
    if (!d || typeof d !== "object" || d.versao !== 1) return null;
    const listas = ["contas", "cartoes", "categorias", "tags", "transacoes", "pagamentosFatura", "orcamentos", "objetivos", "filtrosSalvos"] as const;
    if (!Array.isArray(d.transacoes) || !Array.isArray(d.contas) || !Array.isArray(d.categorias)) return null;
    const base = estadoInicial();
    const e = { ...base, ...d, preferencias: { ...base.preferencias, ...(d.preferencias ?? {}) } } as Estado;
    for (const k of listas) if (!Array.isArray(e[k])) (e as unknown as Record<string, unknown>)[k] = [];
    return e;
  } catch {
    return null;
  }
}

export function AbaDados() {
  const estado = useEstado();
  const substituirEstado = useLoja((s) => s.substituirEstado);
  const arquivo = useRef<HTMLInputElement>(null);
  const [restaurar, setRestaurar] = useState<{ nome: string; estado: Estado } | null>(null);
  const [erro, setErro] = useState("");
  const [apagar1, setApagar1] = useState(false);
  const [apagar2, setApagar2] = useState(false);

  async function escolher(f: File | undefined) {
    setErro("");
    if (!f) return;
    const e = lerBackup(await f.text());
    if (!e) setErro("Esse arquivo não é um backup do GL Finanças.");
    else setRestaurar({ nome: f.name, estado: e });
    if (arquivo.current) arquivo.current.value = "";
  }

  return (
    <Card className="divide-y divide-linha p-6">
      <Secao
        icone={<Download size={20} />}
        cor="#6515DD"
        titulo="Baixar backup (JSON)"
        texto={`Salva tudo (${estado.transacoes.length} transações, ${estado.contas.length} contas, ${estado.cartoes.length} cartões, categorias, planejamentos e objetivos) num arquivo no seu computador.`}
        acao={<Botao onClick={() => exportarBackup(estado)}>Baixar backup</Botao>}
      />
      <Secao
        icone={<Upload size={20} />}
        cor="#4A90E2"
        titulo="Restaurar backup"
        texto="Troca todos os dados deste app pelos de um backup baixado antes."
        acao={
          <>
            <input ref={arquivo} type="file" accept="application/json,.json" className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
            <Botao cor="#4A90E2" tipo="contorno" onClick={() => arquivo.current?.click()}>Escolher arquivo</Botao>
          </>
        }
        rodape={erro && <p className="mt-2 text-[12px] text-despesa">{erro}</p>}
      />
      <Secao
        icone={<Trash2 size={20} />}
        cor="#F44336"
        titulo="Apagar todos os dados"
        texto="Apaga contas, cartões, transações, planejamentos e objetivos e volta pro começo, com as categorias padrão."
        acao={<Botao cor="#F44336" tipo="contorno" onClick={() => setApagar1(true)}>Apagar tudo</Botao>}
      />

      <Confirmar
        aberto={!!restaurar}
        titulo="Restaurar backup"
        rotulo="Restaurar"
        cor="#4A90E2"
        onFechar={() => setRestaurar(null)}
        onConfirmar={() => {
          if (restaurar) substituirEstado(restaurar.estado);
          aviso("Backup restaurado");
        }}
      >
        Trocar os dados atuais pelo backup <b>{restaurar?.nome}</b> ({restaurar?.estado.transacoes.length ?? 0} transações)? O que está no app agora será
        substituído. Se quiser guardar, baixe um backup antes.
      </Confirmar>
      <Confirmar aberto={apagar1} titulo="Apagar todos os dados" rotulo="Continuar" onFechar={() => setApagar1(false)} onConfirmar={() => setApagar2(true)}>
        Isso apaga <b>todas</b> as {estado.transacoes.length} transações, contas, cartões, planejamentos e objetivos. Recomendo baixar um backup antes.
      </Confirmar>
      <Confirmar
        aberto={apagar2}
        titulo="Tem certeza?"
        rotulo="Apagar tudo"
        onFechar={() => setApagar2(false)}
        onConfirmar={() => {
          substituirEstado(estadoInicial());
          aviso("Todos os dados foram apagados");
        }}
      >
        Última confirmação: depois disso não dá pra desfazer (só restaurando um backup).
      </Confirmar>
    </Card>
  );
}

function Secao({ icone, cor, titulo, texto, acao, rodape }: { icone: ReactNode; cor: string; titulo: string; texto: string; acao: ReactNode; rodape?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4 py-5 first:pt-0 last:pb-0">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: cor }}>
        {icone}
      </span>
      <div className="min-w-[220px] flex-1">
        <div className="text-[15px] font-medium">{titulo}</div>
        <div className="text-[12.5px] text-suave">{texto}</div>
        {rodape}
      </div>
      {acao}
    </div>
  );
}
