import { notFound } from 'next/navigation';
import FormAvaliacao from '@/components/FormAvaliacao';
import { exigirSessao } from '@/lib/sessao';
import type { Avaliacao, Foto } from '@/lib/tipos';

export const metadata = { title: 'Avaliação · Avaliador' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditarAvaliacao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, user, perfil } = await exigirSessao();

  const { data: avaliacao } = await supabase.from('avaliacoes').select('*').eq('id', id).maybeSingle<Avaliacao>();
  if (!avaliacao) notFound();

  const { data: linhas } = await supabase
    .from('avaliacao_fotos')
    .select('id, caminho')
    .eq('avaliacao_id', id)
    .order('criado_em');

  let fotos: Foto[] = [];
  if (linhas?.length) {
    const { data: assinadas } = await supabase.storage.from('fotos').createSignedUrls(
      linhas.map((l) => l.caminho as string),
      60 * 60,
    );
    fotos = linhas.map((l, i) => ({ id: l.id as string, caminho: l.caminho as string, url: assinadas?.[i]?.signedUrl ?? null }));
  }

  return (
    <FormAvaliacao
      key={avaliacao.id}
      inicial={avaliacao}
      fotosIniciais={fotos}
      lojaId={perfil.loja_id}
      podeExcluir={perfil.papel === 'gerente' || avaliacao.criado_por === user.id}
    />
  );
}
