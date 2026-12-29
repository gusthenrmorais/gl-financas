// Modelo de dados do GL Finanças. Valores sempre em CENTAVOS (inteiro). Datas "AAAA-MM-DD". Mês "AAAA-MM".

export type Id = string;

export type TipoConta = "corrente" | "poupanca" | "investimento" | "carteira" | "outros";

export interface Conta {
  id: Id;
  nome: string;
  instituicao: string; // chave de INSTITUICOES (ex.: "nubank") ou "outra"
  tipo: TipoConta;
  cor: string;
  saldoInicial: number; // centavos
  incluirNaSoma: boolean;
  arquivada: boolean;
  criadaEm: string;
}

export type Bandeira = "visa" | "mastercard" | "elo" | "amex" | "hipercard" | "outra";

export interface Cartao {
  id: Id;
  nome: string;
  bandeira: Bandeira;
  limite: number; // centavos
  contaPagamentoId: Id;
  diaFechamento: number; // 1..31
  diaVencimento: number; // 1..31
  cor: string;
  arquivado: boolean;
}

export type TipoCategoria = "despesa" | "receita";

export interface Categoria {
  id: Id;
  nome: string;
  tipo: TipoCategoria;
  icone: string; // chave de ICONES
  cor: string;
  paiId?: Id; // subcategoria
  arquivada: boolean;
}

export interface Tag {
  id: Id;
  nome: string;
}

export type TipoTransacao = "despesa" | "receita" | "transferencia" | "cartao";

export interface Anexo {
  nome: string;
  tipo: string;
  caminho?: string; // arquivo na nuvem (bucket privado "anexos")
  dataUrl?: string; // só sem nuvem: o arquivo inteiro guardado no navegador
}

export interface Transacao {
  id: Id;
  tipo: TipoTransacao;
  valor: number; // centavos, sempre positivo
  data: string; // AAAA-MM-DD (data da compra no cartão)
  descricao: string;
  categoriaId?: Id; // despesa, receita, cartao
  contaId?: Id; // despesa, receita, transferencia (origem)
  contaDestinoId?: Id; // transferencia
  cartaoId?: Id; // cartao
  fatura?: string; // cartao: AAAA-MM do vencimento da fatura
  paga: boolean; // despesa/receita/transferencia efetivada; no cartão sempre true
  tags: Id[];
  observacao: string;
  fixa: boolean;
  ignorar: boolean;
  favorita: boolean;
  grupoId?: Id; // repetição/parcelamento
  parcela?: number; // 1..total
  totalParcelas?: number;
  anexos: Anexo[];
  criadaEm: string;
  bancoId?: string; // id da movimentação no extrato do banco (conciliada)
}

export interface PagamentoFatura {
  id: Id;
  cartaoId: Id;
  fatura: string; // AAAA-MM
  contaId: Id;
  valor: number;
  data: string;
  bancoId?: string; // id da movimentação no extrato do banco
}

export interface Orcamento {
  id: Id;
  mes: string; // AAAA-MM
  categoriaId: Id; // ou IMPREVISTOS (ver limites.ts)
  junto?: Id[]; // outras categorias que dividem o mesmo limite (ex.: Lazer + Presentes)
  nome?: string; // nome da caixinha, quando junta mais de uma categoria
  valor: number; // limite em centavos
}

export interface MovimentoObjetivo {
  id: Id;
  data: string;
  valor: number; // positivo = depósito, negativo = retirada
  observacao: string;
}

export interface Objetivo {
  id: Id;
  nome: string;
  valorAlvo: number;
  dataAlvo: string;
  cor: string;
  icone: string;
  descricao: string;
  concluido: boolean;
  movimentos: MovimentoObjetivo[];
  criadoEm: string;
}

export interface FiltroTransacoes {
  de?: string;
  ate?: string;
  categorias: Id[];
  contas: Id[]; // contas e cartões
  tags: Id[];
  situacoes: ("paga" | "pendente")[];
  tipos: TipoTransacao[];
}

export interface FiltroSalvo {
  id: Id;
  nome: string;
  filtro: FiltroTransacoes;
}

export type CardDashboard =
  | "despesasCategoria"
  | "frequenciaGastos"
  | "balancoMensal"
  | "pendentes"
  | "orcamento"
  | "favoritas"
  | "calendario"
  | "contas"
  | "receitasCategoria"
  | "balancoSemestral"
  | "balancoTrimestral"
  | "cartoes"
  | "objetivos"
  | "economia"
  | "perfil";

export interface Preferencias {
  nomeUsuario: string;
  tema: "claro" | "escuro";
  moeda: "BRL";
  cardsEsquerda: CardDashboard[];
  cardsDireita: CardDashboard[];
  agruparPorCartao: boolean;
  alertaPendentes: boolean;
}

export interface Estado {
  versao: 1;
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  tags: Tag[];
  transacoes: Transacao[];
  pagamentosFatura: PagamentoFatura[];
  orcamentos: Orcamento[];
  objetivos: Objetivo[];
  filtrosSalvos: FiltroSalvo[];
  preferencias: Preferencias;
}
