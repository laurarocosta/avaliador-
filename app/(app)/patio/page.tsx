import PatioCliente from '@/components/PatioCliente';
import { exigirSessao } from '@/lib/sessao';
import type { Avaliacao } from '@/lib/tipos';

export const metadata = { title: 'Pátio · Avaliador' };

export default async function Patio() {
  const { supabase, perfil } = await exigirSessao();
  const { data, error } = await supabase
    .from('avaliacoes')
    .select('*')
    .order('atualizado_em', { ascending: false })
    .limit(1000);

  return <PatioCliente inicial={(data ?? []) as Avaliacao[]} lojaId={perfil.loja_id} erro={!!error} />;
}
