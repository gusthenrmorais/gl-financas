// Estado inicial: Carteira + categorias comuns de despesa e receita. Mude à vontade na tela Categorias.
import type { Categoria, Estado, TipoConta } from "./tipos";

const desp: [string, string, string][] = [
  ["Alimentação", "alimentacao", "#E53935"],
  ["Assinatura", "assinatura", "#8E24AA"],
  ["Beleza", "beleza", "#FB8C00"],
  ["Casa", "casa", "#4194C8"],
  ["Compras", "compras", "#8E24AA"],
  ["Doações", "doacao", "#F6D58E"],
  ["Educação", "educacao", "#8E24AA"],
  ["Empréstimos", "emprestimo", "#2614F5"],
  ["Filhos", "crianca", "#7CB342"],
  ["Financiamento", "imovel", "#546E7A"],
  ["Investimentos", "investimento", "#6B8E23"],
  ["Lazer", "lazer", "#00ACC1"],
  ["Operação bancária", "banco", "#757575"],
  ["Outros", "outros", "#9E9E9E"],
  ["Pix", "pix", "#00897B"],
  ["Presentes", "presente", "#F4511E"],
  ["Previdência privada", "previdencia", "#4194C8"],
  ["Saúde", "saude", "#7CB342"],
  ["Serviços", "servicos", "#1E88E5"],
  ["Supermercado", "supermercado", "#43A047"],
  ["Tarifas banco", "tarifa", "#6D4C41"],
  ["Transporte", "transporte", "#2614F5"],
  ["Vestuário", "compras", "#C0CA33"],
  ["Viagem", "viagem", "#039BE5"],
];

const rec: [string, string, string][] = [
  ["Salário", "salario", "#C62828"],
  ["Investimentos", "investimento", "#43A047"],
  ["Presente", "presente", "#F4511E"],
  ["Prêmio", "premio", "#FFB300"],
  ["Reembolso", "pix", "#00897B"],
  ["Outros", "outros", "#9E9E9E"],
];

let n = 0;
const id = (p: string) => `${p}-${++n}`;

export function estadoInicial(): Estado {
  n = 0;
  const categorias: Categoria[] = [
    ...desp.map(([nome, icone, cor]) => ({ id: id("cd"), nome, icone, cor, tipo: "despesa" as const, arquivada: false })),
    ...rec.map(([nome, icone, cor]) => ({ id: id("cr"), nome, icone, cor, tipo: "receita" as const, arquivada: false })),
  ];
  return {
    versao: 1,
    contas: [
      {
        id: "conta-carteira",
        nome: "Carteira",
        instituicao: "carteira",
        tipo: "carteira",
        cor: "#43A047",
        saldoInicial: 0,
        incluirNaSoma: true,
        arquivada: false,
        criadaEm: new Date().toISOString(),
      },
    ],
    cartoes: [],
    categorias,
    tags: [],
    transacoes: [],
    pagamentosFatura: [],
    orcamentos: [],
    objetivos: [],
    filtrosSalvos: [],
    preferencias: {
      nomeUsuario: "Minha casa",
      tema: "claro",
      moeda: "BRL",
      cardsEsquerda: ["despesasCategoria", "balancoMensal", "orcamento"],
      cardsDireita: ["receitasCategoria", "cartoes"],
      agruparPorCartao: false,
      alertaPendentes: false,
    },
  };
}

export const TIPOS_CONTA: { id: TipoConta; nome: string }[] = [
  { id: "corrente", nome: "Conta corrente" },
  { id: "poupanca", nome: "Poupança" },
  { id: "investimento", nome: "Investimento" },
  { id: "carteira", nome: "Carteira" },
  { id: "outros", nome: "Outros" },
];

/** Instituições pro "Qual é a instituição financeira…". Cor = cor da marca, sigla no lugar do logo. */
export const INSTITUICOES: { id: string; nome: string; cor: string; sigla: string }[] = [
  { id: "santander", nome: "Santander", cor: "#EC0000", sigla: "S" },
  { id: "nubank", nome: "Nubank", cor: "#820AD1", sigla: "nu" },
  { id: "itau", nome: "Itaú", cor: "#EC7000", sigla: "it" },
  { id: "bb", nome: "Banco do Brasil", cor: "#F8D117", sigla: "BB" },
  { id: "caixa", nome: "Caixa", cor: "#005CA9", sigla: "CX" },
  { id: "bradesco", nome: "Bradesco", cor: "#CC092F", sigla: "B" },
  { id: "inter", nome: "Inter", cor: "#FF7A00", sigla: "in" },
  { id: "c6", nome: "C6 Bank", cor: "#242424", sigla: "C6" },
  { id: "sicoob", nome: "Sicoob", cor: "#00A091", sigla: "SC" },
  { id: "sicredi", nome: "Sicredi", cor: "#33A02C", sigla: "SI" },
  { id: "picpay", nome: "PicPay", cor: "#21C25E", sigla: "PP" },
  { id: "mercadopago", nome: "Mercado Pago", cor: "#00B1EA", sigla: "MP" },
  { id: "xp", nome: "XP Investimentos", cor: "#111111", sigla: "XP" },
  { id: "btg", nome: "BTG Pactual", cor: "#0B2240", sigla: "BTG" },
  { id: "carteira", nome: "Carteira", cor: "#43A047", sigla: "$" },
  { id: "outra", nome: "Outra instituição", cor: "#757575", sigla: "?" },
];

export const BANDEIRAS = [
  { id: "visa", nome: "Visa" },
  { id: "mastercard", nome: "Mastercard" },
  { id: "elo", nome: "Elo" },
  { id: "amex", nome: "American Express" },
  { id: "hipercard", nome: "Hipercard" },
  { id: "outra", nome: "Outra" },
] as const;

export const PERIODOS = [
  { id: "diario", nome: "Dias" },
  { id: "semanal", nome: "Semanas" },
  { id: "quinzenal", nome: "Quinzenas" },
  { id: "mensal", nome: "Meses" },
  { id: "bimestral", nome: "Bimestres" },
  { id: "trimestral", nome: "Trimestres" },
  { id: "semestral", nome: "Semestres" },
  { id: "anual", nome: "Anos" },
] as const;
export type Periodo = (typeof PERIODOS)[number]["id"];
