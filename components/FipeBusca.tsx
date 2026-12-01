'use client';

import { useEffect, useState } from 'react';
import type { HistoricoFipe, Opcao, PrecoFipe } from '@/lib/fipe/rotas';
import { brl, pct } from '@/lib/formato';

export type EscolhaFipe = {
  modelo: string;
  ano: number | null;
  fipe: number;
  codigoFipe: string;
  anoCodigo: string;
  mes: string;
};

export async function consultar<T>(caminho: string): Promise<T> {
  const r = await fetch(`/api/fipe/${caminho}`);
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((corpo as { erro?: string }).erro ?? 'Falha ao consultar a FIPE.');
  return corpo as T;
}

export function paraEscolha(p: PrecoFipe, anoCodigo: string): EscolhaFipe {
  return {
    modelo: `${p.marca} ${p.modelo}`,
    ano: p.anoModelo,
    fipe: p.valor,
    codigoFipe: p.codigoFipe,
    anoCodigo,
    mes: p.mesReferencia,
  };
}

export default function FipeBusca({ onEscolher }: { onEscolher: (e: EscolhaFipe) => void }) {
  const [modo, setModo] = useState<'modelo' | 'codigo'>('modelo');
  const [marcas, setMarcas] = useState<Opcao[]>([]);
  const [modelos, setModelos] = useState<Opcao[]>([]);
  const [anos, setAnos] = useState<Opcao[]>([]);
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [ano, setAno] = useState('');
  const [codigo, setCodigo] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [preco, setPreco] = useState<PrecoFipe | null>(null);
  const [historico, setHistorico] = useState<HistoricoFipe | null>(null);

  async function tentar<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setErro('');
    setCarregando(true);
    try {
      return await fn();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao consultar a FIPE.');
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    tentar(() => consultar<Opcao[]>('carros/marcas')).then((m) => m && setMarcas(m));
  }, []);

  function limparResultado() {
    setPreco(null);
    setHistorico(null);
  }

  async function escolherMarca(v: string) {
    setMarca(v);
    setModelo('');
    setAno('');
    setModelos([]);
    setAnos([]);
    limparResultado();
    if (v) {
      const m = await tentar(() => consultar<Opcao[]>(`carros/marcas/${v}/modelos`));
      if (m) setModelos(m);
    }
  }

  async function escolherModelo(v: string) {
    setModelo(v);
    setAno('');
    setAnos([]);
    limparResultado();
    if (v) {
      const a = await tentar(() => consultar<Opcao[]>(`carros/marcas/${marca}/modelos/${v}/anos`));
      if (a) setAnos(a);
    }
  }

  async function mostrarPreco(caminhoPreco: string, anoCodigo: string) {
    limparResultado();
    const p = await tentar(() => consultar<PrecoFipe>(caminhoPreco));
    if (!p) return;
    setPreco(p);
    onEscolher(paraEscolha(p, anoCodigo));
    // Histórico é um extra: se falhar, não atrapalha
    consultar<HistoricoFipe>(`carros/codigo/${p.codigoFipe}/anos/${anoCodigo}/historico`)
      .then(setHistorico)
      .catch(() => setHistorico(null));
  }

  async function escolherAno(v: string) {
    setAno(v);
    if (v) await mostrarPreco(`carros/marcas/${marca}/modelos/${modelo}/anos/${v}`, v);
  }

  async function buscarCodigo(e: React.FormEvent) {
    e.preventDefault();
    const c = codigo.trim();
    if (!/^\d{6}-\d$/.test(c)) {
      setErro('Código FIPE no formato 005340-6.');
      return;
    }
    setAno('');
    limparResultado();
    const a = await tentar(() => consultar<Opcao[]>(`carros/codigo/${c}/anos`));
    if (a) setAnos(a);
  }

  async function escolherAnoCodigo(v: string) {
    setAno(v);
    if (v) await mostrarPreco(`carros/codigo/${codigo.trim()}/anos/${v}`, v);
  }

  return (
    <div className="fipe">
      <div className="tabs" role="group" aria-label="Tipo de busca" style={{ gridColumn: '1 / -1', margin: 0 }}>
        <button type="button" className="chip" aria-pressed={modo === 'modelo'} onClick={() => { setModo('modelo'); setAnos([]); setAno(''); limparResultado(); }}>
          Por modelo
        </button>
        <button type="button" className="chip" aria-pressed={modo === 'codigo'} onClick={() => { setModo('codigo'); setAnos([]); setAno(''); limparResultado(); }}>
          Por código FIPE
        </button>
      </div>

      {modo === 'modelo' ? (
        <>
          <label>
            Marca
            <select value={marca} onChange={(e) => escolherMarca(e.target.value)} disabled={!marcas.length}>
              <option value="">{marcas.length ? 'Escolha' : 'Carregando…'}</option>
              {marcas.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Modelo
            <select value={modelo} onChange={(e) => escolherModelo(e.target.value)} disabled={!modelos.length}>
              <option value="">Escolha</option>
              {modelos.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ano
            <select value={ano} onChange={(e) => escolherAno(e.target.value)} disabled={!anos.length}>
              <option value="">Escolha</option>
              {anos.map((a) => (
                <option key={a.codigo} value={a.codigo}>
                  {a.nome}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <form onSubmit={buscarCodigo} style={{ display: 'contents' }}>
            <label>
              Código FIPE
              <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="005340-6" inputMode="numeric" />
            </label>
            <div style={{ display: 'flex', alignItems: 'end' }}>
              <button className="btn ghost small" disabled={carregando}>
                Buscar anos
              </button>
            </div>
          </form>
          <label>
            Ano
            <select value={ano} onChange={(e) => escolherAnoCodigo(e.target.value)} disabled={!anos.length}>
              <option value="">Escolha</option>
              {anos.map((a) => (
                <option key={a.codigo} value={a.codigo}>
                  {a.nome}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {erro ? (
        <p className="erro" role="alert">
          {erro}
        </p>
      ) : preco ? (
        <p role="status">
          <b>{preco.valorTexto}</b> · {preco.marca} {preco.modelo} · {preco.zeroKm ? 'zero km' : preco.anoModelo} {preco.combustivel} · código{' '}
          {preco.codigoFipe} · {preco.mesReferencia}
          {historico && historico.historico.length > 1 && (
            <>
              <br />
              Últimos meses:{' '}
              {historico.historico
                .slice()
                .reverse()
                .map((h) => `${h.mes.split(' ')[0]} ${brl(h.valor)}`)
                .join(' → ')}
              {historico.variacaoPct != null && ` (${historico.variacaoPct >= 0 ? '+' : ''}${pct(historico.variacaoPct)})`}
            </>
          )}
        </p>
      ) : (
        <p>{carregando ? 'Consultando a FIPE…' : 'Escolha o carro para preencher modelo, ano e valor FIPE.'}</p>
      )}
    </div>
  );
}
