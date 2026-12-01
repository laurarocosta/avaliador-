import { redirect } from 'next/navigation';
import EquipeCliente from '@/components/EquipeCliente';
import { exigirSessao } from '@/lib/sessao';
import type { Convite, Perfil } from '@/lib/tipos';

export const metadata = { title: 'Equipe · Avaliador' };

export default async function Equipe() {
  const { supabase, perfil, user } = await exigirSessao();
  if (perfil.papel !== 'gerente') redirect('/patio');

  const [{ data: membros }, { data: convites }] = await Promise.all([
    supabase.from('perfis').select('id, loja_id, nome, email, papel').eq('loja_id', perfil.loja_id).order('nome'),
    supabase.from('convites').select('id, email, papel, aceito_em, criado_em').is('aceito_em', null).order('criado_em', { ascending: false }),
  ]);

  return (
    <EquipeCliente
      membros={(membros ?? []) as Perfil[]}
      convites={(convites ?? []) as Convite[]}
      lojaId={perfil.loja_id}
      meuId={user.id}
    />
  );
}
