import { criarAdmin } from '@/lib/supabase/admin';
import type { Rota } from './rotas';

const BASE = 'https://fipe.parallelum.com.br/api/v2';

export class ErroFipe extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ErroFipe';
  }
}

export type RespostaFipe = { dados: unknown; origem: 'cache' | 'fipe' | 'cache-vencido' };

/**
 * Consulta a FIPE com cache em duas camadas:
 *  1. tabela fipe_cache no Supabase (compartilhada por todos os usuários e deploys), se houver service role;
 *  2. cache de fetch do Next.js, se não houver.
 * Se a FIPE cair ou estourar o limite diário, devolve o último valor guardado, mesmo vencido.
 */
export async function consultarFipe(rota: Rota): Promise<RespostaFipe> {
  const admin = criarAdmin();
  let guardado: { dados: unknown; expira_em: string } | null = null;

  if (admin) {
    const { data } = await admin.from('fipe_cache').select('dados, expira_em').eq('chave', rota.chave).maybeSingle();
    guardado = data;
    if (guardado && new Date(guardado.expira_em) > new Date()) return { dados: guardado.dados, origem: 'cache' };
  }

  const vencido = (erro: ErroFipe): RespostaFipe => {
    if (guardado) return { dados: guardado.dados, origem: 'cache-vencido' };
    throw erro;
  };

  const url = `${BASE}${rota.origem}${rota.referencia ? `?reference=${rota.referencia}` : ''}`;
  const headers: Record<string, string> = { accept: 'application/json' };
  if (process.env.FIPE_TOKEN) headers['X-Subscription-Token'] = process.env.FIPE_TOKEN;

  let resposta: Response;
  try {
    resposta = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(10_000),
      ...(admin ? { cache: 'no-store' as const } : { next: { revalidate: rota.ttl } }),
    });
  } catch {
    return vencido(new ErroFipe(502, 'A FIPE não respondeu. Tente de novo em instantes.'));
  }

  if (resposta.status === 404) throw new ErroFipe(404, 'Não encontrado na Tabela FIPE.');
  if (resposta.status === 429) return vencido(new ErroFipe(429, 'Limite diário de consultas à FIPE atingido. Configure FIPE_TOKEN para ampliar.'));
  if (!resposta.ok) return vencido(new ErroFipe(502, `A FIPE respondeu com erro ${resposta.status}.`));

  let dados: unknown;
  try {
    dados = rota.normalizar(await resposta.json());
  } catch {
    return vencido(new ErroFipe(502, 'A FIPE devolveu uma resposta inesperada.'));
  }

  if (admin) {
    const expira_em = new Date(Date.now() + rota.ttl * 1000).toISOString();
    const { error } = await admin.from('fipe_cache').upsert({ chave: rota.chave, dados, expira_em, atualizado_em: new Date().toISOString() });
    if (error) console.warn('[fipe] não salvou no cache:', error.message);
  }
  return { dados, origem: 'fipe' };
}
