import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

async function criarLoja(formData: FormData) {
  'use server';
  const nome = String(formData.get('nome') ?? '').trim();
  if (nome.length < 2) redirect('/onboarding?erro=nome');
  const supabase = await createClient();
  const { error } = await supabase.rpc('criar_loja', { p_nome: nome });
  if (error) redirect('/onboarding?erro=falha');
  redirect('/avaliar');
}

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Já está numa loja, ou tem convite pendente? Vai direto pro app.
  const { data: loja } = await supabase.rpc('aceitar_convite_pendente');
  if (loja) redirect('/patio');

  const { erro } = await searchParams;

  return (
    <main className="estreito">
      <h1>Cadastre sua loja</h1>
      <p className="note">
        Você será o gerente e poderá convidar a equipe depois. Se alguém já convidou você, peça para conferir se o convite
        foi feito para <b>{user.email}</b>.
      </p>
      <form action={criarLoja} className="card stackf">
        <label>
          Nome da loja
          <input name="nome" required minLength={2} maxLength={120} placeholder="Ex.: Costa Veículos" />
        </label>
        {erro === 'nome' && <p className="erro">Digite o nome da loja.</p>}
        {erro === 'falha' && <p className="erro">Não foi possível criar a loja. Tente de novo.</p>}
        <button className="btn">Criar loja</button>
      </form>
      <form action="/sair" method="post">
        <button className="btn ghost small">Sair</button>
      </form>
    </main>
  );
}
