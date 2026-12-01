'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Navegacao({ gerente }: { gerente: boolean }) {
  const p = usePathname();
  const links = [
    { href: '/avaliar', rotulo: 'Avaliar', ativo: p === '/avaliar' },
    { href: '/patio', rotulo: 'Pátio', ativo: p.startsWith('/patio') || (p.startsWith('/avaliar/') && p !== '/avaliar') },
    ...(gerente ? [{ href: '/equipe', rotulo: 'Equipe', ativo: p.startsWith('/equipe') }] : []),
  ];
  return (
    <nav aria-label="Seções">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.ativo ? 'page' : undefined}>
          {l.rotulo}
        </Link>
      ))}
      <form action="/sair" method="post">
        <button type="submit">Sair</button>
      </form>
    </nav>
  );
}
