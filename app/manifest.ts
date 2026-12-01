import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Avaliador de Compra',
    short_name: 'Avaliador',
    description: 'Avaliação de seminovos, preço máximo de compra e controle do pátio',
    start_url: '/patio',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0b3d9e',
    lang: 'pt-BR',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
