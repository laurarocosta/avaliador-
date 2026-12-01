import Link from 'next/link';
import Navegacao from '@/components/Navegacao';
import { exigirSessao } from '@/lib/sessao';

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil, loja } = await exigirSessao();
  return (
    <>
      <header className="top">
        <div className="in">
          <Link href="/patio" className="brand">
            Avaliador
          </Link>
          <span className="loja">
            {loja.nome}
            {perfil.nome ? ` · ${perfil.nome}` : ''}
          </span>
          <Navegacao gerente={perfil.papel === 'gerente'} />
        </div>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
