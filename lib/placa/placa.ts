/**
 * Consulta de placa: validação e normalização (código puro, testado com `npm test`).
 * Fonte: API FIPE v2, GET /plates/{placa} (https://fipe.api.br/docs/api/busca-por-placa-alpha)
 */
import { valorParaNumero } from '../fipe/rotas';

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23). */
const RE_PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;

export function limparPlaca(texto: string): string {
  return String(texto ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function placaValida(texto: string): boolean {
  return RE_PLACA.test(limparPlaca(texto));
}

export type VersaoFipePlaca = { codigoFipe: string; modelo: string; valor: number; valorTexto: string };

export type DadosPlaca = {
  placa: string;
  marca: string;
  modelo: string;
  /** Ano do modelo (quando vem "2019/2020", fica 2020) */
  ano: number | null;
  anoTexto: string;
  cor: string;
  combustivel: string;
  potencia: string;
  municipio: string;
  uf: string;
  importado: boolean;
  /** Final do chassi (a API esconde o começo) */
  chassiFinal: string;
  segmento: string;
  versoesFipe: VersaoFipePlaca[];
  consultadoEm: string;
};

export function anoDoModelo(texto: unknown): number | null {
  const partes = String(texto ?? '').match(/\d{4}/g);
  if (!partes?.length) return null;
  const ano = Number(partes[partes.length - 1]);
  return ano >= 1950 && ano <= 2100 ? ano : null;
}

export function normalizarPlaca(bruto: unknown, agora = new Date()): DadosPlaca {
  if (!bruto || typeof bruto !== 'object') throw new Error('resposta inesperada da consulta de placa');
  const o = bruto as Record<string, unknown>;
  const s = (v: unknown) => (v == null ? '' : String(v).trim());
  const versoes = (Array.isArray(o.fipePrices) ? o.fipePrices : []).map((p: Record<string, unknown>) => ({
    codigoFipe: s(p.codeFipe),
    modelo: s(p.model),
    valor: valorParaNumero(p.price),
    valorTexto: s(p.price),
  }));
  return {
    placa: limparPlaca(s(o.plate)),
    marca: s(o.brand),
    modelo: s(o.model),
    ano: anoDoModelo(o.year),
    anoTexto: s(o.year),
    cor: s(o.color),
    combustivel: s(o.fuel),
    potencia: s(o.power),
    municipio: s(o.city),
    uf: s(o.state),
    importado: o.imported === true,
    chassiFinal: s(o.chassis).replace(/^\*+/, ''),
    segmento: s(o.segment),
    versoesFipe: versoes.filter((v) => /^\d{6}-\d$/.test(v.codigoFipe)),
    consultadoEm: agora.toISOString(),
  };
}

/**
 * Escolhe o código de ano da FIPE (ex.: "2020-1") que corresponde ao ano do veículo.
 * Se houver mais de um combustível no mesmo ano, prefere o que bate com o combustível da placa.
 */
export function escolherAnoFipe(
  anos: { codigo: string; nome: string }[],
  ano: number | null,
  combustivel = '',
): string | null {
  if (!ano) return null;
  const doAno = anos.filter((a) => a.codigo.startsWith(`${ano}-`));
  if (!doAno.length) return null;
  const c = combustivel.toLowerCase();
  const chave = c.includes('diesel') ? 'diesel' : c.includes('lcool') || c.includes('etanol') ? 'lcool' : c ? 'gasolina' : '';
  return (chave && doAno.find((a) => a.nome.toLowerCase().includes(chave))?.codigo) || doAno[0].codigo;
}
