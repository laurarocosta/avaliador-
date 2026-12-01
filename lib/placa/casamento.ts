/**
 * Casa a descrição da placa (padrão Denatran, ex.: "HILUX SWSRVA2HF") com os nomes da Tabela FIPE
 * (ex.: "Hilux SW4 SRV 4x4 2.7 16V Flex Aut. 7L"). Código puro, testado com `npm test`.
 */
import type { Opcao } from '../fipe/rotas';

export function semAcento(s: string): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function palavras(s: string): string[] {
  return semAcento(s)
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** Como as marcas aparecem na placa → como aparecem na FIPE */
const APELIDOS: Record<string, string[]> = {
  vw: ['volkswagen'],
  volkswagen: ['vw'],
  gm: ['chevrolet'],
  chevrolet: ['gm'],
  chev: ['chevrolet', 'gm'],
  mb: ['mercedes'],
  mercedes: ['mercedes'],
  m: ['mercedes'],
  mmc: ['mitsubishi'],
  caoa: ['chery', 'caoa'],
  lr: ['land'],
  imp: [],
};

/** Acha a marca da FIPE que corresponde à marca da placa. */
export function acharMarca(marcas: Opcao[], marcaPlaca: string): Opcao | null {
  const alvo = palavras(marcaPlaca.replace(/[/.]/g, ' '));
  if (!alvo.length) return null;
  const procura = new Set<string>();
  for (const p of alvo) {
    if (p.length >= 2) procura.add(p);
    for (const a of APELIDOS[p] ?? []) procura.add(a);
  }
  let melhor: Opcao | null = null;
  let melhorPontos = 0;
  for (const m of marcas) {
    const nomes = palavras(m.nome.replace(/-/g, ' '));
    let pontos = 0;
    for (const n of nomes) if (procura.has(n)) pontos += n.length;
    // a primeira palavra da placa (a marca em si) vale mais
    if (alvo.some((p) => (p.length >= 3 && nomes.includes(p)) || (APELIDOS[p] ?? []).some((a) => nomes.includes(a)))) pontos += 10;
    if (pontos > melhorPontos) {
      melhor = m;
      melhorPontos = pontos;
    }
  }
  return melhorPontos >= 10 ? melhor : null;
}

/**
 * Pontua o quanto um nome da FIPE combina com o modelo da placa. 0 = não serve.
 * Regras: o modelo-base (1ª palavra da FIPE) precisa aparecer na placa; cada outra palavra da FIPE
 * que aparece na placa soma pontos (palavra inteira vale mais que pedaço).
 */
export function pontuarModelo(nomeFipe: string, modeloPlaca: string): number {
  const pp = palavras(modeloPlaca);
  const junto = pp.join('').replace(/\./g, '');
  const fp = palavras(nomeFipe);
  if (!pp.length || !fp.length) return 0;

  const base = fp[0].replace(/\./g, '');
  if (!(pp.includes(fp[0]) || junto.includes(base))) return 0;

  let pontos = 0;
  for (const t of new Set(fp)) {
    const u = t.replace(/\./g, '');
    if (u.length < 2) continue;
    if (pp.includes(t) || pp.includes(u)) {
      pontos += u.length + 2;
    } else if (junto.includes(u)) {
      pontos += u.length;
    } else {
      // "comfor" na placa ↔ "comfort" na FIPE
      const prefixo = pp.find((p) => p.length >= 4 && u.startsWith(p));
      if (prefixo) {
        pontos += prefixo.length;
        continue;
      }
      // "sw4" na FIPE ↔ "sw" dentro de "swsrva2hf"
      const semNumero = u.replace(/\d+$/, '');
      if (semNumero.length >= 2 && semNumero !== u && junto.includes(semNumero)) pontos += semNumero.length;
    }
  }
  // desempate leve: nomes mais curtos com o mesmo acerto ficam na frente
  return Math.max(0, pontos - fp.length * 0.1);
}

export type Candidato = { modeloCodigo: string; nome: string; anoCodigo: string; pontos: number };

/** Ordena os modelos da FIPE pelo quanto combinam com a placa (só os que servem). */
export function rankearModelos(
  listas: { anoCodigo: string; modelos: Opcao[] }[],
  modeloPlaca: string,
  limite = 6,
): Candidato[] {
  const vistos = new Map<string, Candidato>();
  for (const { anoCodigo, modelos } of listas) {
    for (const m of modelos) {
      const pontos = pontuarModelo(m.nome, modeloPlaca);
      if (pontos <= 0) continue;
      const atual = vistos.get(m.codigo);
      if (!atual || pontos > atual.pontos) vistos.set(m.codigo, { modeloCodigo: m.codigo, nome: m.nome, anoCodigo, pontos });
    }
  }
  return [...vistos.values()].sort((a, b) => b.pontos - a.pontos).slice(0, limite);
}

/** Códigos de ano da FIPE a tentar, na ordem: ano do modelo e ano seguinte, com o combustível da placa. */
export function anosParaTentar(ano: number | null, combustivel: string): string[] {
  if (!ano) return [];
  const c = semAcento(combustivel);
  const codigos = c.includes('diesel') ? ['3'] : c.includes('alcool') && !c.includes('gasolina') ? ['2', '1'] : ['1'];
  const lista: string[] = [];
  for (const a of [ano, ano + 1]) for (const k of codigos) lista.push(`${a}-${k}`);
  return lista;
}
