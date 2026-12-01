import { NextResponse, type NextRequest } from 'next/server';
import { consultarFipe, ErroFipe } from '@/lib/fipe/cliente';
import { ErroRota, interpretarCaminho } from '@/lib/fipe/rotas';
import { createClient } from '@/lib/supabase/server';

/**
 * API FIPE do Avaliador. Rotas e formato de resposta: ver README (seção "API FIPE").
 * Exige usuário logado.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ caminho: string[] }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: 'Faça login para consultar a FIPE.' }, { status: 401 });

  const { caminho } = await params;
  try {
    const rota = interpretarCaminho(caminho, request.nextUrl.searchParams.get('referencia'));
    const { dados, origem } = await consultarFipe(rota);
    return NextResponse.json(dados, {
      headers: {
        'Cache-Control': 'private, max-age=300',
        'X-Fipe-Origem': origem,
      },
    });
  } catch (e) {
    if (e instanceof ErroRota) return NextResponse.json({ erro: e.message }, { status: 400 });
    if (e instanceof ErroFipe) return NextResponse.json({ erro: e.message }, { status: e.status });
    console.error('[fipe]', e);
    return NextResponse.json({ erro: 'Erro interno ao consultar a FIPE.' }, { status: 500 });
  }
}
