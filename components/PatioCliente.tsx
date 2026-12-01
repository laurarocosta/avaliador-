'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { calcular, diasNoPatio, estaNoPatio, lucroDoCarro, mudancaDeStatus, num, resumoPatio } from '@/lib/calculo';
import { brl, hojeISO, numeroBR } from '@/lib/formato';
import { STATUS_ROTULO, type Avaliacao, type Status } from '@/lib/tipos';

type Filtro = 'todos' | 'patio' | 'avaliado' | 'vendido';
const FILTROS: [Filtro, string][] = [
  ['todos', 'Todos'],
  ['patio', 'No pátio'],
  ['avaliado', 'Só avaliados'],
  ['vendido', 'Vendidos'],
];

const NUMERICOS = [
  'ano', 'km', 'fipe', 'preco_venda', 'valor_pedido', 'despesa_documentacao', 'despesa_transferencia',
  'despesa_estetica', 'despesa_outras', 'comissao_pct', 'margem_pct', 'valor_pago', 'vendido_por',
] as const;

/** O tempo real pode entregar colunas numeric como texto: normaliza para número. */
function normalizar(linha: unknown): Avaliacao {
  const a = { ...(linha as Record<string, unknown>) };
  for (const k of NUMERICOS) if (a[k] != null) a[k] = num(a[k]);
  return a as unknown as Avaliacao;
}

function ordenar(l: Avaliacao[]) {
  return [...l].sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
}

export default function PatioCliente({ inicial, lojaId, erro }: { inicial: Avaliacao[]; lojaId: string; erro: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [lista, setLista] = useState<Avaliacao[]>(inicial);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');
  const [aviso, setAviso] = useState(erro ? 'Não consegui carregar o pátio. Recarregue a página.' : '');

  // Tempo real: mudanças feitas por outras pessoas da equipe aparecem sozinhas
  useEffect(() => {
    const canal = supabase
      .channel(`patio-${lojaId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'avaliacoes', filter: `loja_id=eq.${lojaId}` },
        (p) => {
          const n = normalizar(p.new);
          setLista((l) => ordenar([n, ...l.filter((x) => x.id !== n.id)]));
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'avaliacoes', filter: `loja_id=eq.${lojaId}` },
        (p) => {
          const n = normalizar(p.new);
          setLista((l) => ordenar(l.map((x) => (x.id === n.id ? n : x))));
        },
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'avaliacoes' }, (p) =>
        setLista((l) => l.filter((x) => x.id !== (p.old as { id?: string }).id)),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [supabase, lojaId]);

  async function atualizar(a: Avaliacao, patch: Partial<Avaliacao>) {
    const antes = lista;
    setLista((l) => l.map((x) => (x.id === a.id ? { ...x, ...patch } : x)));
    const { error } = await supabase.from('avaliacoes').update(patch).eq('id', a.id);
    if (error) {
      setLista(antes);
      setAviso('Não consegui salvar a alteração. Tente de novo.');
    } else setAviso('');
  }

  function mudarStatus(a: Avaliacao, novo: Status) {
    atualizar(a, mudancaDeStatus(a, novo, hojeISO()));
  }

  function mudarValor(a: Avaliacao, campo: 'valor_pago' | 'vendido_por', texto: string) {
    const v = texto.trim() === '' ? null : num(texto);
    if (v === a[campo]) return;
    atualizar(a, { [campo]: v });
  }

  const resumo = resumoPatio(lista);
  const q = busca.trim().toLowerCase();
  const visiveis = lista.filter(
    (a) =>
      (filtro === 'todos' || (filtro === 'patio' ? estaNoPatio(a) : a.status === filtro)) &&
      (!q || `${a.placa} ${a.modelo}`.toLowerCase().includes(q)),
  );

  const kpis: [string, string][] = [
    ['Carros no pátio', String(resumo.noPatio)],
    ['Dinheiro parado', brl(resumo.dinheiroParado)],
    ['Lucro com vendidos', brl(resumo.lucroVendidos)],
    ['Dias médios no pátio', resumo.diasMedios == null ? '—' : String(resumo.diasMedios)],
  ];

  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', justifyContent: 'space-between' }}>
        <div>
          <h1>Pátio</h1>
          <p className="note" style={{ margin: 0 }}>
            Tudo o que a loja avaliou, comprou e vendeu. Mude status e valores direto na lista.
          </p>
        </div>
        <Link href="/avaliar" className="btn">
          Nova avaliação
        </Link>
      </div>

      <div className="kpis">
        {kpis.map(([l, v]) => (
          <div className="kpi" key={l}>
            <span>{l}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>

      <div className="filt">
        {FILTROS.map(([f, rotulo]) => (
          <button key={f} type="button" className="chip" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {rotulo}
          </button>
        ))}
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar placa ou modelo" aria-label="Buscar placa ou modelo" />
      </div>

      {aviso && (
        <p className="erro" role="alert">
          {aviso}
        </p>
      )}

      {!lista.length ? (
        <div className="empty">
          Nenhuma avaliação ainda. <Link href="/avaliar">Avalie o primeiro carro</Link>.
        </div>
      ) : !visiveis.length ? (
        <div className="empty">Nada encontrado com esse filtro.</div>
      ) : (
        <table className="stack">
          <thead>
            <tr>
              <th>Placa</th>
              <th>Veículo</th>
              <th>Status</th>
              <th>Pago (R$)</th>
              <th>Vendido por (R$)</th>
              <th className="r">Dias</th>
              <th className="r">Lucro</th>
              <th>
                <span className="sr">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((a) => {
              const r = calcular(a);
              const lucro = lucroDoCarro(a);
              const dias = diasNoPatio(a);
              return (
                <tr key={a.id}>
                  <td data-l="Placa">
                    <Link href={`/avaliar/${a.id}`} className="pl">
                      {a.placa || '—'}
                    </Link>
                  </td>
                  <td data-l="Veículo">
                    {a.modelo} {a.ano ?? ''}
                    <br />
                    <small>
                      {a.km != null ? `${numeroBR(a.km)} km · ` : ''}máx. {brl(r.maximo)}
                    </small>
                  </td>
                  <td data-l="Status">
                    <select value={a.status} onChange={(e) => mudarStatus(a, e.target.value as Status)} aria-label="Status">
                      {Object.entries(STATUS_ROTULO).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td data-l="Pago (R$)">
                    <input
                      key={`p-${a.id}-${a.valor_pago}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      defaultValue={a.valor_pago ?? ''}
                      placeholder={a.valor_pedido ? String(a.valor_pedido) : ''}
                      onBlur={(e) => mudarValor(a, 'valor_pago', e.target.value)}
                      aria-label="Valor pago"
                    />
                  </td>
                  <td data-l="Vendido por (R$)">
                    <input
                      key={`v-${a.id}-${a.vendido_por}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      defaultValue={a.vendido_por ?? ''}
                      placeholder={a.preco_venda ? String(a.preco_venda) : ''}
                      onBlur={(e) => mudarValor(a, 'vendido_por', e.target.value)}
                      aria-label="Vendido por"
                    />
                  </td>
                  <td data-l="Dias" className="r">
                    {dias ?? '—'}
                  </td>
                  <td data-l="Lucro" className={`r${lucro != null && lucro < 0 ? ' neg' : ''}`}>
                    {lucro == null ? '—' : brl(lucro)}
                    {lucro != null && a.status !== 'vendido' && (
                      <>
                        <br />
                        <small>estimado</small>
                      </>
                    )}
                  </td>
                  <td data-l="" className="act">
                    <Link href={`/avaliar/${a.id}`} className="btn ghost small">
                      Abrir
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
