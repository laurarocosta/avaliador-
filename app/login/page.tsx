'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function Login() {
  const router = useRouter();
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setAviso('');
    setEnviando(true);
    const supabase = createClient();
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        router.replace('/onboarding');
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: { data: { nome }, emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (error) throw error;
        if (data.session) {
          router.replace('/onboarding');
          router.refresh();
        } else {
          setAviso('Conta criada. Enviamos um link de confirmação para o seu e-mail.');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErro(
        msg.includes('Invalid login credentials')
          ? 'E-mail ou senha incorretos.'
          : msg.includes('already registered')
            ? 'Este e-mail já tem conta. Use “Entrar”.'
            : msg.includes('Password should be')
              ? 'A senha precisa ter pelo menos 6 caracteres.'
              : msg,
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="estreito">
      <h1>Avaliador</h1>
      <p className="note">Avaliação de seminovos e controle do pátio da loja.</p>
      <div className="tabs" role="group" aria-label="Entrar ou criar conta">
        <button type="button" className="chip" aria-pressed={modo === 'entrar'} onClick={() => setModo('entrar')}>
          Entrar
        </button>
        <button type="button" className="chip" aria-pressed={modo === 'criar'} onClick={() => setModo('criar')}>
          Criar conta
        </button>
      </div>
      <form className="card stackf" onSubmit={enviar}>
        {modo === 'criar' && (
          <label>
            Seu nome
            <input value={nome} onChange={(e) => setNome(e.target.value)} required autoComplete="name" />
          </label>
        )}
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Senha
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            required
            minLength={6}
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
          />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {aviso && <p className="ok-msg" role="status">{aviso}</p>}
        <button className="btn" disabled={enviando}>
          {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
        {modo === 'criar' && (
          <p className="note" style={{ margin: 0 }}>
            Foi convidado por uma loja? Crie a conta com o mesmo e-mail do convite e você entra direto na equipe.
          </p>
        )}
      </form>
    </main>
  );
}
