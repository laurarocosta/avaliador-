import { criarAdmin } from '@/lib/supabase/admin';
import { normalizarPlaca, type DadosPlaca } from './placa';

const BASE = 'https://fipe.parallelum.com.br/api/v2';
/** Dados de uma placa quase não mudam: guarda por 180 dias para economizar a cota */
const TTL = 180 * 24 * 3600;

export class ErroPlaca extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ErroPlaca';
  }
}

export type Cota = { limite: number | null; restante: number | null };
export type RespostaPlaca = { dados: DadosPlaca; origem: 'cache' | 'consulta'; cota: Cota | null };

function lerCota(h: Headers): Cota | null {
  const n = (v: string | null) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  const limite = n(h.get('X-Plate-Quota-Limit'));
  const restante = n(h.get('X-Plate-Quota-Remaining'));
  return limite == null && restante == null ? null : { limite, restante };
}

/** placa já validada e limpa (ABC1234 / ABC1D23) */
export async function consultarPlaca(placa: string, forcar = false): Promise<RespostaPlaca> {
  const admin = criarAdmin();
  const chave = `placa:${placa}`;

  if (admin && !forcar) {
    const { data } = await admin.from('fipe_cache').select('dados, expira_em').eq('chave', chave).maybeSingle();
    if (data && new Date(data.expira_em) > new Date()) return { dados: data.dados as DadosPlaca, origem: 'cache', cota: null };
  }

  const headers: Record<string, string> = { accept: 'application/json' };
  if (process.env.FIPE_TOKEN) headers['X-Subscription-Token'] = process.env.FIPE_TOKEN;

  let r: Response;
  try {
    r = await fetch(`${BASE}/plates/${placa}`, { headers, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ErroPlaca(502, 'O serviço de consulta de placa não respondeu. Tente de novo em instantes.');
  }
  const cota = lerCota(r.headers);

  if (r.status === 404) throw new ErroPlaca(404, 'Placa não encontrada.');
  if (r.status === 429)
    throw new ErroPlaca(429, 'A cota mensal de consultas de placa acabou. Ela renova no próximo mês, ou contrate um plano em fipe.api.br.');
  if (r.status === 400) throw new ErroPlaca(400, 'Placa inválida.');
  if (!r.ok) throw new ErroPlaca(502, `A consulta de placa respondeu com erro ${r.status}.`);

  let dados: DadosPlaca;
  try {
    dados = normalizarPlaca(await r.json());
  } catch {
    throw new ErroPlaca(502, 'A consulta de placa devolveu uma resposta inesperada.');
  }

  if (admin) {
    const { error } = await admin.from('fipe_cache').upsert({
      chave,
      dados,
      expira_em: new Date(Date.now() + TTL * 1000).toISOString(),
      atualizado_em: new Date().toISOString(),
    });
    if (error) console.warn('[placa] não salvou no cache:', error.message);
  }
  return { dados, origem: 'consulta', cota };
}
