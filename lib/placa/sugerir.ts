import { consultarFipe, ErroFipe } from '@/lib/fipe/cliente';
import { interpretarCaminho, type Opcao, type PrecoFipe } from '@/lib/fipe/rotas';
import { acharMarca, anosParaTentar, rankearModelos } from './casamento';
import type { DadosPlaca } from './placa';

export type AlternativaFipe = { marcaCodigo: string; modeloCodigo: string; anoCodigo: string; nome: string };
export type SugestaoFipe = { preco: PrecoFipe; anoCodigo: string; escolhida: AlternativaFipe; alternativas: AlternativaFipe[] };

async function fipe<T>(segmentos: string[]): Promise<T> {
  return (await consultarFipe(interpretarCaminho(segmentos))).dados as T;
}

/**
 * Quando a consulta de placa não traz versão FIPE, procura na Tabela FIPE os modelos da marca
 * naquele ano e escolhe o que mais combina com a descrição da placa.
 * Todas as consultas usam o cache da FIPE, então repetir não pesa.
 */
export async function sugerirFipe(d: DadosPlaca): Promise<SugestaoFipe | null> {
  const marcas = await fipe<Opcao[]>(['carros', 'marcas']);
  const marca = acharMarca(marcas, d.marca);
  if (!marca) return null;

  const listas: { anoCodigo: string; modelos: Opcao[] }[] = [];
  for (const anoCodigo of anosParaTentar(d.ano, d.combustivel)) {
    try {
      listas.push({ anoCodigo, modelos: await fipe<Opcao[]>(['carros', 'marcas', marca.codigo, 'anos', anoCodigo, 'modelos']) });
    } catch (e) {
      if (!(e instanceof ErroFipe && e.status === 404)) throw e; // ano sem modelos: tenta o próximo
    }
  }

  const ranking = rankearModelos(listas, d.modelo, 6);
  if (!ranking.length) return null;

  const alternativas = ranking.map((c) => ({ marcaCodigo: marca.codigo, modeloCodigo: c.modeloCodigo, anoCodigo: c.anoCodigo, nome: c.nome }));
  const escolhida = alternativas[0];
  const preco = await fipe<PrecoFipe>(['carros', 'marcas', marca.codigo, 'modelos', escolhida.modeloCodigo, 'anos', escolhida.anoCodigo]);
  return { preco, anoCodigo: escolhida.anoCodigo, escolhida, alternativas };
}
