/**
 * Rotas da API FIPE do Avaliador (em português) → API pública v2 da FIPE.
 * Código puro, sem dependência do Next: dá para testar com `npm test`.
 *
 * Fonte: https://fipe.parallelum.com.br/api/v2 (docs: https://fipe.api.br/docs/api)
 */

export const TIPOS = { carros: 'cars', motos: 'motorcycles', caminhoes: 'trucks' } as const;
export type TipoVeiculo = keyof typeof TIPOS;

export type Opcao = { codigo: string; nome: string };
export type Referencia = { codigo: number; mes: string };

export type PrecoFipe = {
  tipo: TipoVeiculo;
  marca: string;
  modelo: string;
  codigoFipe: string;
  /** null quando é zero km (a FIPE usa 32000 como ano) */
  anoModelo: number | null;
  zeroKm: boolean;
  combustivel: string;
  siglaCombustivel: string;
  valor: number;
  valorTexto: string;
  mesReferencia: string;
};

export type PontoHistorico = { mes: string; valor: number; valorTexto: string; referencia: number | null };

export type HistoricoFipe = Omit<PrecoFipe, 'valor' | 'valorTexto' | 'mesReferencia'> & {
  /** Mais recente primeiro */
  historico: PontoHistorico[];
  /** Variação do mês mais antigo para o mais recente, em % (null se houver menos de 2 meses) */
  variacaoPct: number | null;
};

const HORA = 3600;
const DIA = 24 * HORA;

export type Rota = {
  /** Caminho na API de origem, sem a base */
  origem: string;
  referencia: number | null;
  /** Por quanto tempo a resposta pode ficar em cache (segundos) */
  ttl: number;
  /** Chave única de cache */
  chave: string;
  normalizar: (bruto: unknown) => unknown;
};

export class ErroRota extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErroRota';
  }
}

const RE_ID = /^\d{1,6}$/;
const RE_ANO = /^\d{4,5}-\d$/; // 2020-1, 32000-1 (zero km)
const RE_CODIGO = /^\d{6}-\d$/; // 005340-6
const RE_REFERENCIA = /^\d{1,4}$/;

/** "R$ 86.170,00" → 86170 */
export function valorParaNumero(texto: unknown): number {
  const s = String(texto ?? '').replace(/[^\d,]/g, '').replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function lista(bruto: unknown): Record<string, unknown>[] {
  if (Array.isArray(bruto)) return bruto as Record<string, unknown>[];
  if (bruto && typeof bruto === 'object') {
    const o = bruto as Record<string, unknown>;
    for (const k of ['models', 'modelos', 'data']) if (Array.isArray(o[k])) return o[k] as Record<string, unknown>[];
  }
  throw new Error('resposta inesperada da FIPE');
}

export function normalizarOpcoes(bruto: unknown): Opcao[] {
  return lista(bruto).map((x) => ({ codigo: String(x.code ?? x.codigo ?? ''), nome: String(x.name ?? x.nome ?? '') }));
}

export function normalizarReferencias(bruto: unknown): Referencia[] {
  return lista(bruto).map((x) => ({ codigo: Number(x.code), mes: String(x.month ?? '') }));
}

function base(tipo: TipoVeiculo, o: Record<string, unknown>) {
  const ano = Number(o.modelYear);
  const zeroKm = ano >= 3000;
  return {
    tipo,
    marca: String(o.brand ?? ''),
    modelo: String(o.model ?? ''),
    codigoFipe: String(o.codeFipe ?? ''),
    anoModelo: zeroKm || !Number.isFinite(ano) ? null : ano,
    zeroKm,
    combustivel: String(o.fuel ?? ''),
    siglaCombustivel: String(o.fuelAcronym ?? ''),
  };
}

export function normalizarPreco(tipo: TipoVeiculo, bruto: unknown): PrecoFipe {
  if (!bruto || typeof bruto !== 'object') throw new Error('resposta inesperada da FIPE');
  const o = bruto as Record<string, unknown>;
  return {
    ...base(tipo, o),
    valor: valorParaNumero(o.price),
    valorTexto: String(o.price ?? ''),
    mesReferencia: String(o.referenceMonth ?? ''),
  };
}

export function normalizarHistorico(tipo: TipoVeiculo, bruto: unknown): HistoricoFipe {
  if (!bruto || typeof bruto !== 'object') throw new Error('resposta inesperada da FIPE');
  const o = bruto as Record<string, unknown>;
  const pontos: PontoHistorico[] = (Array.isArray(o.priceHistory) ? o.priceHistory : []).map((p: Record<string, unknown>) => ({
    mes: String(p.month ?? ''),
    valor: valorParaNumero(p.price),
    valorTexto: String(p.price ?? ''),
    referencia: p.reference != null && Number.isFinite(Number(p.reference)) ? Number(p.reference) : null,
  }));
  pontos.sort((a, b) => (b.referencia ?? 0) - (a.referencia ?? 0));
  const novo = pontos[0]?.valor;
  const velho = pontos[pontos.length - 1]?.valor;
  const variacaoPct = pontos.length >= 2 && velho ? ((novo - velho) / velho) * 100 : null;
  return { ...base(tipo, o), historico: pontos, variacaoPct };
}

/**
 * Traduz o caminho pedido ao Avaliador para a rota de origem.
 *
 *   referencias
 *   {tipo}/marcas
 *   {tipo}/marcas/{marca}/modelos
 *   {tipo}/marcas/{marca}/modelos/{modelo}/anos
 *   {tipo}/marcas/{marca}/modelos/{modelo}/anos/{ano}        → preço
 *   {tipo}/marcas/{marca}/anos
 *   {tipo}/marcas/{marca}/anos/{ano}/modelos
 *   {tipo}/codigo/{codigoFipe}/anos
 *   {tipo}/codigo/{codigoFipe}/anos/{ano}                    → preço
 *   {tipo}/codigo/{codigoFipe}/anos/{ano}/historico          → histórico de preços
 *
 * tipo: carros | motos | caminhoes. Query opcional: ?referencia=340
 */
export function interpretarCaminho(segmentos: string[], referenciaTexto?: string | null): Rota {
  let referencia: number | null = null;
  if (referenciaTexto) {
    if (!RE_REFERENCIA.test(referenciaTexto)) throw new ErroRota('referencia inválida');
    referencia = Number(referenciaTexto);
  }
  const fim = (origem: string, ttl: number, normalizar: Rota['normalizar']): Rota => ({
    origem,
    referencia,
    ttl,
    chave: `${origem}?ref=${referencia ?? 'atual'}`,
    normalizar,
  });

  let s: string[];
  try {
    s = segmentos.map((x) => decodeURIComponent(x).trim());
  } catch {
    throw new ErroRota('caminho inválido');
  }
  if (s.length === 1 && s[0] === 'referencias') return fim('/references', 6 * HORA, normalizarReferencias);

  const tipo = s[0] as TipoVeiculo;
  if (!Object.hasOwn(TIPOS, tipo)) throw new ErroRota('tipo deve ser carros, motos ou caminhoes');
  const t = TIPOS[tipo];
  const r = s.slice(1);
  const id = (v: string | undefined, re: RegExp, nome: string) => {
    if (!v || !re.test(v)) throw new ErroRota(`${nome} inválido`);
    return v;
  };
  // Preço de um mês fechado não muda; o "mês atual" é revisto a cada 12 h
  const ttlPreco = referencia ? 365 * DIA : 12 * HORA;

  if (r[0] === 'marcas') {
    if (r.length === 1) return fim(`/${t}/brands`, 7 * DIA, normalizarOpcoes);
    const marca = id(r[1], RE_ID, 'marca');
    if (r[2] === 'modelos') {
      if (r.length === 3) return fim(`/${t}/brands/${marca}/models`, 7 * DIA, normalizarOpcoes);
      const modelo = id(r[3], RE_ID, 'modelo');
      if (r[4] === 'anos') {
        if (r.length === 5) return fim(`/${t}/brands/${marca}/models/${modelo}/years`, 7 * DIA, normalizarOpcoes);
        const ano = id(r[5], RE_ANO, 'ano');
        if (r.length === 6)
          return fim(`/${t}/brands/${marca}/models/${modelo}/years/${ano}`, ttlPreco, (b) => normalizarPreco(tipo, b));
      }
    }
    if (r[2] === 'anos') {
      if (r.length === 3) return fim(`/${t}/brands/${marca}/years`, 7 * DIA, normalizarOpcoes);
      const ano = id(r[3], RE_ANO, 'ano');
      if (r[4] === 'modelos' && r.length === 5) return fim(`/${t}/brands/${marca}/years/${ano}/models`, 7 * DIA, normalizarOpcoes);
    }
  }

  if (r[0] === 'codigo') {
    const codigo = id(r[1], RE_CODIGO, 'código FIPE');
    if (r[2] === 'anos') {
      if (r.length === 3) return fim(`/${t}/${codigo}/years`, 7 * DIA, normalizarOpcoes);
      const ano = id(r[3], RE_ANO, 'ano');
      if (r.length === 4) return fim(`/${t}/${codigo}/years/${ano}`, ttlPreco, (b) => normalizarPreco(tipo, b));
      if (r[4] === 'historico' && r.length === 5)
        return fim(`/${t}/${codigo}/years/${ano}/history`, 12 * HORA, (b) => normalizarHistorico(tipo, b));
    }
  }

  throw new ErroRota('rota não encontrada');
}
