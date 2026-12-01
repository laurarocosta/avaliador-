import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cliente: SupabaseClient | null | undefined;

/**
 * Cliente com a service role (ignora RLS). Só no servidor, nunca em componente 'use client'.
 * Retorna null se SUPABASE_SERVICE_ROLE_KEY não estiver configurada.
 */
export function criarAdmin(): SupabaseClient | null {
  if (cliente !== undefined) return cliente;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  cliente = url && chave ? createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  return cliente;
}
