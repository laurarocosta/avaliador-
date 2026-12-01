import type { Avaliacao, Checklist, DadosAvaliacao, Status } from './tipos';

/** Converte qualquer coisa vinda de input/banco em número finito (ou 0). */
export function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v == null || v === '') return 0;
  const s = String(v).trim();
  // "68.500,50" (formato BR) → 68500.5 ; "3.5" (input type=number) → 3.5
  const n = parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n : 0;
}

export function totalReparos(checklist: Checklist | null | undefined): number {
  let total = 0;
  for (const item of Object.values(checklist ?? {})) {
    if (item?.reparo) total += Math.max(0, num(item.custo));
  }
  return total;
}

type EntradaCalculo = Pick<
  DadosAvaliacao,
  | 'preco_venda'
  | 'valor_pedido'
  | 'checklist'
  | 'despesa_documentacao'
  | 'despesa_transferencia'
  | 'despesa_estetica'
  | 'despesa_outras'
  | 'comissao_pct'
  | 'margem_pct'
>;

export type Veredito = 'sem_venda' | 'nao_fecha' | 'sem_pedido' | 'da_negocio' | 'apertado' | 'nao_compensa';

export type Resultado = {
  venda: number;
  reparos: number;
  despesas: number;
  comissao: number;
  margem: number;
  /** Preço máximo de compra para atingir a margem desejada. */
  maximo: number;
  pedido: number;
  /** Lucro se pagar o valor pedido pelo vendedor (null se não houver pedido). */
  lucroNoPedido: number | null;
  /** Lucro sobre o preço de venda, em % (null se não houver pedido). */
  lucroNoPedidoPct: number | null;
  veredito: Veredito;
};

/**
 * Regra do preço máximo:
 *   máximo = venda − comissão − margem − reparos − despesas
 * onde comissão e margem são percentuais do preço de venda.
 */
export function calcular(a: EntradaCalculo): Resultado {
  const venda = Math.max(0, num(a.preco_venda));
  const reparos = totalReparos(a.checklist);
  const despesas =
    num(a.despesa_documentacao) + num(a.despesa_transferencia) + num(a.despesa_estetica) + num(a.despesa_outras);
  const comissao = (venda * num(a.comissao_pct)) / 100;
  const margem = (venda * num(a.margem_pct)) / 100;
  const maximo = venda - comissao - margem - reparos - despesas;
  const pedido = Math.max(0, num(a.valor_pedido));

  let lucroNoPedido: number | null = null;
  let lucroNoPedidoPct: number | null = null;
  if (pedido > 0 && venda > 0) {
    lucroNoPedido = venda - comissao - reparos - despesas - pedido;
    lucroNoPedidoPct = (lucroNoPedido / venda) * 100;
  }

  let veredito: Veredito;
  if (venda <= 0) veredito = 'sem_venda';
  else if (maximo <= 0) veredito = 'nao_fecha';
  else if (lucroNoPedido == null) veredito = 'sem_pedido';
  else if (pedido <= maximo) veredito = 'da_negocio';
  else if (lucroNoPedido > 0) veredito = 'apertado';
  else veredito = 'nao_compensa';

  return { venda, reparos, despesas, comissao, margem, maximo, pedido, lucroNoPedido, lucroNoPedidoPct, veredito };
}

const NO_PATIO: Status[] = ['comprado', 'a_venda'];
export const estaNoPatio = (a: Pick<Avaliacao, 'status'>) => NO_PATIO.includes(a.status);

/** Valor pago (ou, se ainda não informado, o valor pedido). */
export function custoDeCompra(a: Pick<Avaliacao, 'valor_pago' | 'valor_pedido'>): number {
  return num(a.valor_pago) || num(a.valor_pedido);
}

/** Lucro real (vendido) ou estimado (ainda no pátio). null se faltar o preço de compra. */
export function lucroDoCarro(a: Avaliacao): number | null {
  const pago = custoDeCompra(a);
  const venda = num(a.vendido_por) || num(a.preco_venda);
  if (!pago || !venda) return null;
  const r = calcular({ ...a, preco_venda: venda });
  return venda - r.comissao - r.reparos - r.despesas - pago;
}

/** Dias entre a compra e a venda (ou hoje). null se ainda não foi comprado. */
export function diasNoPatio(a: Pick<Avaliacao, 'comprado_em' | 'vendido_em'>, hoje = new Date()): number | null {
  if (!a.comprado_em) return null;
  const inicio = new Date(a.comprado_em + 'T00:00:00');
  const fim = a.vendido_em ? new Date(a.vendido_em + 'T00:00:00') : hoje;
  const d = Math.floor((fim.getTime() - inicio.getTime()) / 86_400_000);
  return Number.isFinite(d) ? Math.max(0, d) : null;
}

export type ResumoPatio = {
  noPatio: number;
  dinheiroParado: number;
  lucroVendidos: number;
  diasMedios: number | null;
};

export function resumoPatio(lista: Avaliacao[], hoje = new Date()): ResumoPatio {
  const patio = lista.filter(estaNoPatio);
  const vendidos = lista.filter((a) => a.status === 'vendido');
  const dinheiroParado = patio.reduce((s, a) => {
    const r = calcular(a);
    return s + custoDeCompra(a) + r.reparos + r.despesas;
  }, 0);
  const lucroVendidos = vendidos.reduce((s, a) => s + (lucroDoCarro(a) ?? 0), 0);
  const dias = patio.map((a) => diasNoPatio(a, hoje)).filter((d): d is number => d != null);
  const diasMedios = dias.length ? Math.round(dias.reduce((s, d) => s + d, 0) / dias.length) : null;
  return { noPatio: patio.length, dinheiroParado, lucroVendidos, diasMedios };
}

/** Campos de data que mudam junto com o status. */
export function mudancaDeStatus(
  a: Pick<Avaliacao, 'comprado_em' | 'vendido_em' | 'valor_pago' | 'valor_pedido'>,
  novo: Status,
  hojeISO: string,
): Partial<Avaliacao> {
  const p: Partial<Avaliacao> = { status: novo };
  if ((novo === 'comprado' || novo === 'a_venda') && !a.comprado_em) p.comprado_em = hojeISO;
  if (novo === 'vendido') {
    p.comprado_em = a.comprado_em ?? hojeISO;
    p.vendido_em = a.vendido_em ?? hojeISO;
  } else {
    p.vendido_em = null;
  }
  if (novo === 'avaliado' || novo === 'nao_fechou') p.comprado_em = null;
  if (novo !== 'avaliado' && novo !== 'nao_fechou' && !num(a.valor_pago) && num(a.valor_pedido)) {
    p.valor_pago = num(a.valor_pedido);
  }
  return p;
}
