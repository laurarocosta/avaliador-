import FormAvaliacao from '@/components/FormAvaliacao';
import { exigirSessao } from '@/lib/sessao';

export const metadata = { title: 'Nova avaliação · Avaliador' };

export default async function NovaAvaliacao() {
  const { perfil } = await exigirSessao();
  return <FormAvaliacao key="nova" inicial={null} fotosIniciais={[]} lojaId={perfil.loja_id} podeExcluir={false} />;
}
