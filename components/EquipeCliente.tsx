'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Convite, Papel, Perfil } from '@/lib/tipos';

const PAPEL: Record<Papel, string> = { gerente: 'Gerente', avaliador: 'Avaliador' };

export default function EquipeCliente({
  membros,
  convites,
  lojaId,
  meuId,
}: {
  membros: Perfil[];
  convites: Convite[];
  lojaId: string;
  meuId: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState('');
  const [papel, setPapel] = useState<Papel>('avaliador');
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function executar(acao: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    let falhou = false;
    setOcupado(true);
    setMsg(null);
    const { error } = await acao();
    setOcupado(false);
    if (error) {
      const m = error.message;
      falhou = true;
      setMsg({
        tipo: 'erro',
        texto: m.includes('pelo menos um gerente')
          ? 'A loja precisa de pelo menos um gerente.'
          : m.includes('duplicate')
            ? 'Este e-mail já foi convidado.'
            : 'Não deu certo. Tente de novo.',
      });
      return !falhou;
    }
    setMsg({ tipo: 'ok', texto: ok });
    router.refresh();
    return true;
  }

  function convidar(e: React.FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!em.includes('@')) return;
    if (membros.some((m) => m.email.toLowerCase() === em)) {
      setMsg({ tipo: 'erro', texto: 'Essa pessoa já está na equipe.' });
      return;
    }
    executar(
      () => supabase.from('convites').insert({ loja_id: lojaId, email: em, papel }),
      `Convite registrado. Peça para ${em} criar a conta no app com esse e-mail.`,
    ).then((ok) => ok && setEmail(''));
  }

  return (
    <>
      <h1>Equipe</h1>
      <p className="note">
        Quem você convidar entra direto na loja ao criar a conta com o e-mail do convite. Avaliadores avaliam e mexem no pátio;
        gerentes também cuidam da equipe e podem excluir qualquer avaliação.
      </p>

      {msg && (
        <p className={msg.tipo === 'erro' ? 'erro' : 'ok-msg'} role="status">
          {msg.texto}
        </p>
      )}

      <form className="card" onSubmit={convidar}>
        <h2>Convidar</h2>
        <div className="fields">
          <label className="wide">
            E-mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nome@exemplo.com" />
          </label>
          <label>
            Papel
            <select value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>
              <option value="avaliador">Avaliador</option>
              <option value="gerente">Gerente</option>
            </select>
          </label>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            <button className="btn" disabled={ocupado}>
              Convidar
            </button>
          </div>
        </div>
      </form>

      <section className="card">
        <h2>Membros</h2>
        <table className="stack">
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Papel</th>
              <th>
                <span className="sr">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {membros.map((m) => (
              <tr key={m.id}>
                <td data-l="Nome">
                  {m.nome || '—'}
                  {m.id === meuId ? ' (você)' : ''}
                </td>
                <td data-l="E-mail">{m.email}</td>
                <td data-l="Papel">
                  <select
                    value={m.papel}
                    disabled={ocupado}
                    aria-label={`Papel de ${m.nome || m.email}`}
                    onChange={(e) =>
                      executar(() => supabase.rpc('definir_papel', { p_usuario: m.id, p_papel: e.target.value }), 'Papel atualizado.')
                    }
                  >
                    {Object.entries(PAPEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td data-l="" className="act">
                  {m.id !== meuId && (
                    <button
                      type="button"
                      className="btn danger small"
                      disabled={ocupado}
                      onClick={() => executar(() => supabase.rpc('remover_membro', { p_usuario: m.id }), 'Removido da equipe.')}
                    >
                      Remover
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Convites pendentes</h2>
        {!convites.length ? (
          <p className="note" style={{ margin: 0 }}>
            Nenhum convite pendente.
          </p>
        ) : (
          <table className="stack">
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Papel</th>
                <th>
                  <span className="sr">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {convites.map((c) => (
                <tr key={c.id}>
                  <td data-l="E-mail">{c.email}</td>
                  <td data-l="Papel">{PAPEL[c.papel]}</td>
                  <td data-l="" className="act">
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={ocupado}
                      onClick={() => executar(() => supabase.from('convites').delete().eq('id', c.id), 'Convite cancelado.')}
                    >
                      Cancelar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
