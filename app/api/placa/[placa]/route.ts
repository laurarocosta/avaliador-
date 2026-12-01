import { NextResponse, type NextRequest } from 'next/server';
import { consultarPlaca, ErroPlaca } from '@/lib/placa/cliente';
import { limparPlaca, placaValida } from '@/lib/placa/placa';
import { sugerirFipe, type SugestaoFipe } from '@/lib/placa/sugerir';
import { createClient } from '@/lib/supabase/server';

/**
 * GET /api/placa/{placa}           → dados do veículo pela placa (usa o cache se houver)
 * GET /api/placa/{placa}?forcar=1  → ignora o cache e consulta de novo (gasta cota)
 * Se a placa vier sem versão FIPE, a resposta traz `sugestao`: a versão da FIPE que mais combina
 * com a descrição da placa, já com o preço, e as alternativas.
 * Exige usuário logado e com loja.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ placa: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: 'Faça login.' }, { status: 401 });

  const { data: perfil } = await supabase.from('perfis').select('loja_id').eq('id', user.id).maybeSingle();
  if (!perfil?.loja_id) return NextResponse.json({ erro: 'Cadastre ou entre numa loja primeiro.' }, { status: 403 });

  const { placa: bruta } = await params;
  const placa = limparPlaca(decodeURIComponent(bruta));
  if (!placaValida(placa)) {
    return NextResponse.json({ erro: 'Placa inválida. Use o formato ABC1234 ou ABC1D23.' }, { status: 400 });
  }

  try {
    const r = await consultarPlaca(placa, request.nextUrl.searchParams.get('forcar') === '1');
    let sugestao: SugestaoFipe | null = null;
    if (!r.dados.versoesFipe.length) {
      // Não deixa a falta da FIPE derrubar a consulta de placa
      sugestao = await sugerirFipe(r.dados).catch((e) => {
        console.warn('[placa] sem sugestão FIPE:', e instanceof Error ? e.message : e);
        return null;
      });
    }
    return NextResponse.json({ ...r, sugestao }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    if (e instanceof ErroPlaca) return NextResponse.json({ erro: e.message }, { status: e.status });
    console.error('[placa]', e);
    return NextResponse.json({ erro: 'Erro interno na consulta de placa.' }, { status: 500 });
  }
}
