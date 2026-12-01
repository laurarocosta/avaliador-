import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Perfil } from '@/lib/tipos';

/** Usuário logado + perfil + loja. Redireciona se faltar algo. Memoizado por requisição. */
export const exigirSessao = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: perfil } = await supabase
    .from('perfis')
    .select('id, loja_id, nome, email, papel')
    .eq('id', user.id)
    .single<Perfil>();
  if (!perfil?.loja_id) redirect('/onboarding');

  const { data: loja } = await supabase.from('lojas').select('id, nome').eq('id', perfil.loja_id).single<{ id: string; nome: string }>();

  return { supabase, user, perfil: perfil as Perfil & { loja_id: string }, loja: loja ?? { id: perfil.loja_id, nome: '' } };
});
