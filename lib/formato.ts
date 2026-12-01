const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const inteiro = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const brl = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : moeda.format(Math.round(n)));
export const numeroBR = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : inteiro.format(n));
export const pct = (n: number | null | undefined, casas = 1) =>
  n == null || !Number.isFinite(n) ? '—' : `${n.toFixed(casas).replace('.', ',')}%`;

/** Data de hoje no fuso de Brasília, como YYYY-MM-DD. */
export function hojeISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Placa só com letras e números, em maiúsculas (ABC1D23). */
export const normalizarPlaca = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
