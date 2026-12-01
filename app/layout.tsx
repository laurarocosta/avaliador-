import type { Metadata, Viewport } from 'next';
import { Inter, Saira_Condensed } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-texto' });
const saira = Saira_Condensed({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-titulo' });

export const metadata: Metadata = {
  title: 'Avaliador',
  description: 'Avaliação de seminovos e controle do pátio',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b3d9e',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${saira.variable}`}>
      <body>{children}</body>
    </html>
  );
}
