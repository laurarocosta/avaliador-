import type { DadosPlaca } from './placa/placa';

export const ITENS_CHECKLIST = [
  { chave: 'lataria', rotulo: 'Lataria e pintura' },
  { chave: 'vidros', rotulo: 'Para-brisa e vidros' },
  { chave: 'pneus', rotulo: 'Pneus' },
  { chave: 'freios', rotulo: 'Freios' },
  { chave: 'motor', rotulo: 'Motor (ruído, vazamento, fumaça)' },
  { chave: 'cambio', rotulo: 'Câmbio e embreagem' },
  { chave: 'suspensao', rotulo: 'Suspensão e direção' },
  { chave: 'ar', rotulo: 'Ar-condicionado' },
  { chave: 'eletrica', rotulo: 'Elétrica e painel' },
  { chave: 'interior', rotulo: 'Interior e bancos' },
  { chave: 'revisoes', rotulo: 'Manual e revisões' },
  { chave: 'chave', rotulo: 'Chave reserva' },
] as const;

export type ItemChecklist = { reparo: boolean; custo: number };
export type Checklist = Record<string, ItemChecklist | undefined>;

export type Status = 'avaliado' | 'comprado' | 'a_venda' | 'vendido' | 'nao_fechou';
export type Papel = 'gerente' | 'avaliador';

export const STATUS_ROTULO: Record<Status, string> = {
  avaliado: 'Avaliado',
  comprado: 'Comprado',
  a_venda: 'À venda',
  vendido: 'Vendido',
  nao_fechou: 'Não fechou',
};

export type Avaliacao = {
  id: string;
  loja_id: string;
  criado_por: string | null;
  placa: string;
  modelo: string;
  ano: number | null;
  km: number | null;
  fipe: number | null;
  codigo_fipe: string | null;
  fipe_ano_codigo: string | null;
  fipe_mes: string | null;
  dados_placa: DadosPlaca | null;
  preco_venda: number | null;
  valor_pedido: number | null;
  checklist: Checklist;
  despesa_documentacao: number;
  despesa_transferencia: number;
  despesa_estetica: number;
  despesa_outras: number;
  comissao_pct: number;
  margem_pct: number;
  observacoes: string;
  status: Status;
  valor_pago: number | null;
  vendido_por: number | null;
  comprado_em: string | null;
  vendido_em: string | null;
  criado_em: string;
  atualizado_em: string;
};

/** Campos que o formulário de avaliação edita. */
export type DadosAvaliacao = Pick<
  Avaliacao,
  | 'placa'
  | 'modelo'
  | 'ano'
  | 'km'
  | 'fipe'
  | 'codigo_fipe'
  | 'fipe_ano_codigo'
  | 'fipe_mes'
  | 'dados_placa'
  | 'preco_venda'
  | 'valor_pedido'
  | 'checklist'
  | 'despesa_documentacao'
  | 'despesa_transferencia'
  | 'despesa_estetica'
  | 'despesa_outras'
  | 'comissao_pct'
  | 'margem_pct'
  | 'observacoes'
>;

export type Perfil = {
  id: string;
  loja_id: string | null;
  nome: string;
  email: string;
  papel: Papel;
};

export type Convite = {
  id: string;
  email: string;
  papel: Papel;
  aceito_em: string | null;
  criado_em: string;
};

export type Foto = { id: string; caminho: string; url: string | null };
