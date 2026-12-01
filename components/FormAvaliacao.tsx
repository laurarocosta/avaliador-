'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { calcular, num, type Resultado } from '@/lib/calculo';
import { brl, normalizarPlaca, pct } from '@/lib/formato';
import { ITENS_CHECKLIST, type Avaliacao, type Checklist, type DadosAvaliacao, type Foto } from '@/lib/tipos';
import FipeBusca, { consultar, paraEscolha, type EscolhaFipe } from './FipeBusca';
import type { Opcao, PrecoFipe } from '@/lib/fipe/rotas';
import { escolherAnoFipe, placaValida, type DadosPlaca, type VersaoFipePlaca } from '@/lib/placa/placa';
import type { AlternativaFipe, SugestaoFipe } from '@/lib/placa/sugerir';

type CampoNum =
  | 'ano'
  | 'km'
  | 'fipe'
  | 'preco_venda'
  | 'valor_pedido'
  | 'despesa_documentacao'
  | 'despesa_transferencia'
  | 'despesa_estetica'
  | 'despesa_outras'
  | 'comissao_pct'
  | 'margem_pct';

type Form = {
  placa: string;
  modelo: string;
  observacoes: string;
  checklist: Checklist;
  codigo_fipe: string | null;
  fipe_ano_codigo: string | null;
  fipe_mes: string | null;
  dados_placa: DadosPlaca | null;
} & Record<CampoNum, string>;

const OPCIONAIS: CampoNum[] = ['ano', 'km', 'fipe', 'preco_venda', 'valor_pedido'];
const MAX_FOTOS = 12;

function paraForm(a: Avaliacao | null): Form {
  const s = (v: number | null | undefined, padrao = '') => (v == null ? padrao : String(v));
  return {
    placa: a?.placa ?? '',
    modelo: a?.modelo ?? '',
    observacoes: a?.observacoes ?? '',
    checklist: a?.checklist ?? {},
    codigo_fipe: a?.codigo_fipe ?? null,
    fipe_ano_codigo: a?.fipe_ano_codigo ?? null,
    fipe_mes: a?.fipe_mes ?? null,
    dados_placa: a?.dados_placa ?? null,
    ano: s(a?.ano),
    km: s(a?.km),
    fipe: s(a?.fipe),
    preco_venda: s(a?.preco_venda),
    valor_pedido: s(a?.valor_pedido),
    despesa_documentacao: s(a?.despesa_documentacao, '350'),
    despesa_transferencia: s(a?.despesa_transferencia, '250'),
    despesa_estetica: s(a?.despesa_estetica, '300'),
    despesa_outras: s(a?.despesa_outras, '0'),
    comissao_pct: s(a?.comissao_pct, '3'),
    margem_pct: s(a?.margem_pct, '12'),
  };
}

function paraDados(f: Form): DadosAvaliacao {
  const opc = (k: CampoNum) => (f[k].trim() === '' ? null : num(f[k]));
  const checklist: Checklist = {};
  for (const { chave } of ITENS_CHECKLIST) {
    const i = f.checklist[chave];
    if (i) checklist[chave] = { reparo: !!i.reparo, custo: Math.max(0, num(i.custo)) };
  }
  return {
    placa: normalizarPlaca(f.placa),
    modelo: f.modelo.trim(),
    observacoes: f.observacoes.trim(),
    checklist,
    ano: opc('ano') == null ? null : Math.round(num(f.ano)),
    km: opc('km') == null ? null : Math.round(num(f.km)),
    fipe: opc('fipe'),
    codigo_fipe: f.codigo_fipe,
    fipe_ano_codigo: f.fipe_ano_codigo,
    fipe_mes: f.fipe_mes,
    dados_placa: f.dados_placa,
    preco_venda: opc('preco_venda'),
    valor_pedido: opc('valor_pedido'),
    despesa_documentacao: num(f.despesa_documentacao),
    despesa_transferencia: num(f.despesa_transferencia),
    despesa_estetica: num(f.despesa_estetica),
    despesa_outras: num(f.despesa_outras),
    comissao_pct: num(f.comissao_pct),
    margem_pct: num(f.margem_pct),
  };
}

function veredito(r: Resultado): { cls: string; titulo: string; texto: string } {
  switch (r.veredito) {
    case 'sem_venda':
      return { cls: '', titulo: 'Falta o preço de venda', texto: 'Informe por quanto pretende vender o carro.' };
    case 'nao_fecha':
      return { cls: 'bad', titulo: 'Não fecha a conta', texto: 'Com esses custos e essa margem, nem de graça dá lucro. Reveja o preço de venda ou os custos.' };
    case 'sem_pedido':
      return { cls: '', titulo: 'Sem valor pedido', texto: 'Digite quanto o vendedor está pedindo para ver o lucro e a contraproposta.' };
    case 'da_negocio':
      return { cls: 'ok', titulo: 'Dá negócio', texto: `Pedem ${brl(r.pedido)}, ${brl(r.maximo - r.pedido)} abaixo do seu máximo. Lucro estimado de ${brl(r.lucroNoPedido)} (${pct(r.lucroNoPedidoPct)} da venda).` };
    case 'apertado':
      return { cls: 'warn', titulo: 'Apertado', texto: `Pedem ${brl(r.pedido)}, ${brl(r.pedido - r.maximo)} acima do seu máximo. O lucro cairia para ${brl(r.lucroNoPedido)} (${pct(r.lucroNoPedidoPct)}). Contraproposta: ${brl(r.maximo)}.` };
    case 'nao_compensa':
      return { cls: 'bad', titulo: 'Não compensa', texto: `Pagando ${brl(r.pedido)}, o prejuízo seria de ${brl(-(r.lucroNoPedido ?? 0))}. Contraproposta: ${brl(r.maximo)}.` };
  }
}

function comprimir(arquivo: File, lado = 1600, qualidade = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(arquivo);
    img.onload = () => {
      const s = Math.min(1, lado / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('falha ao comprimir'))), 'image/jpeg', qualidade);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('imagem inválida'));
    };
    img.src = url;
  });
}

type Pendente = { chave: string; blob: Blob; url: string };

export default function FormAvaliacao({
  inicial,
  fotosIniciais,
  lojaId,
  podeExcluir,
}: {
  inicial: Avaliacao | null;
  fotosIniciais: Foto[];
  lojaId: string;
  podeExcluir: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [f, setF] = useState<Form>(() => paraForm(inicial));
  const [salvoComo, setSalvoComo] = useState(() => JSON.stringify(paraDados(paraForm(inicial))));
  const [fotos, setFotos] = useState<Foto[]>(fotosIniciais);
  const [pendentes, setPendentes] = useState<Pendente[]>([]);
  const [verFipe, setVerFipe] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  const id = inicial?.id ?? null;
  const dados = paraDados(f);
  const r = calcular(dados);
  const v = veredito(r);
  const alterado = JSON.stringify(dados) !== salvoComo || pendentes.length > 0;
  const fipe = num(f.fipe);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: k === 'placa' ? normalizarPlaca(e.target.value) : e.target.value }));

  function marcar(chave: string, reparo: boolean) {
    setF((x) => ({ ...x, checklist: { ...x.checklist, [chave]: { reparo, custo: x.checklist[chave]?.custo ?? 0 } } }));
  }
  function custo(chave: string, valor: string) {
    setF((x) => ({ ...x, checklist: { ...x.checklist, [chave]: { reparo: true, custo: num(valor) } } }));
  }
  function aplicarFipe(e: EscolhaFipe) {
    setF((x) => ({
      ...x,
      modelo: e.modelo,
      ano: e.ano ? String(e.ano) : x.ano,
      fipe: String(e.fipe),
      codigo_fipe: e.codigoFipe || null,
      fipe_ano_codigo: e.anoCodigo || null,
      fipe_mes: e.mes || null,
    }));
  }

  const [atualizandoFipe, setAtualizandoFipe] = useState(false);
  async function atualizarFipe() {
    if (!f.codigo_fipe || !f.fipe_ano_codigo) return;
    setAtualizandoFipe(true);
    setMsg(null);
    try {
      const p = await consultar<PrecoFipe>(`carros/codigo/${f.codigo_fipe}/anos/${f.fipe_ano_codigo}`);
      const antes = num(f.fipe);
      const e = paraEscolha(p, f.fipe_ano_codigo);
      setF((x) => ({ ...x, fipe: String(e.fipe), fipe_mes: e.mes || null }));
      setMsg({ tipo: 'ok', texto: e.fipe === antes ? `FIPE sem mudança (${e.mes}).` : `FIPE atualizada: ${brl(antes)} → ${brl(e.fipe)} (${e.mes}).` });
    } catch (err) {
      setMsg({ tipo: 'erro', texto: err instanceof Error ? err.message : 'Falha ao consultar a FIPE.' });
    } finally {
      setAtualizandoFipe(false);
    }
  }

  const [buscandoPlaca, setBuscandoPlaca] = useState(false);
  const [avisoPlaca, setAvisoPlaca] = useState('');
  const [alternativas, setAlternativas] = useState<AlternativaFipe[]>([]);
  const [modeloEscolhido, setModeloEscolhido] = useState<string | null>(null);

  async function aplicarAlternativa(a: AlternativaFipe) {
    setBuscandoPlaca(true);
    try {
      const p = await consultar<PrecoFipe>(`carros/marcas/${a.marcaCodigo}/modelos/${a.modeloCodigo}/anos/${a.anoCodigo}`);
      aplicarFipe(paraEscolha(p, a.anoCodigo));
      setModeloEscolhido(a.modeloCodigo);
    } catch (e) {
      setAvisoPlaca(e instanceof Error ? e.message : 'Falha ao consultar a FIPE.');
    } finally {
      setBuscandoPlaca(false);
    }
  }

  async function aplicarVersao(d: DadosPlaca, v: VersaoFipePlaca) {
    setBuscandoPlaca(true);
    try {
      // Acha o código de ano da FIPE para trazer o valor do mês atual e permitir "Atualizar valor FIPE" depois
      const anos = await consultar<Opcao[]>(`carros/codigo/${v.codigoFipe}/anos`);
      const anoCodigo = escolherAnoFipe(anos, d.ano, d.combustivel);
      if (anoCodigo) {
        const p = await consultar<PrecoFipe>(`carros/codigo/${v.codigoFipe}/anos/${anoCodigo}`);
        aplicarFipe(paraEscolha(p, anoCodigo));
        return;
      }
    } catch {
      // segue com o valor que veio junto da placa
    } finally {
      setBuscandoPlaca(false);
    }
    setF((x) => ({
      ...x,
      modelo: `${d.marca} ${v.modelo}`.trim(),
      ano: d.ano ? String(d.ano) : x.ano,
      fipe: v.valor ? String(v.valor) : x.fipe,
      codigo_fipe: v.codigoFipe,
      fipe_ano_codigo: null,
      fipe_mes: null,
    }));
  }

  async function buscarPlaca(forcar = false) {
    if (!placaValida(f.placa)) {
      setAvisoPlaca('Digite a placa completa: ABC1234 ou ABC1D23.');
      return;
    }
    setAvisoPlaca('');
    setBuscandoPlaca(true);
    try {
      const r = await fetch(`/api/placa/${f.placa}${forcar ? '?forcar=1' : ''}`);
      const corpo = (await r.json().catch(() => ({}))) as {
        erro?: string;
        dados?: DadosPlaca;
        origem?: string;
        cota?: { limite: number | null; restante: number | null } | null;
        sugestao?: SugestaoFipe | null;
      };
      if (!r.ok || !corpo.dados) throw new Error(corpo.erro ?? 'Falha na consulta de placa.');
      const d = corpo.dados;
      setF((x) => ({
        ...x,
        dados_placa: d,
        modelo: x.modelo || `${d.marca} ${d.modelo}`.trim(),
        ano: d.ano ? String(d.ano) : x.ano,
      }));
      const cota = corpo.cota?.restante != null ? ` Consultas de placa restantes no mês: ${corpo.cota.restante}.` : '';
      setAvisoPlaca((corpo.origem === 'cache' ? 'Dados guardados de uma consulta anterior (não gastou cota).' : 'Placa consultada.') + cota);
      setAlternativas([]);
      setModeloEscolhido(null);
      if (d.versoesFipe.length === 1) await aplicarVersao(d, d.versoesFipe[0]);
      else if (!d.versoesFipe.length && corpo.sugestao) {
        aplicarFipe(paraEscolha(corpo.sugestao.preco, corpo.sugestao.anoCodigo));
        setAlternativas(corpo.sugestao.alternativas);
        setModeloEscolhido(corpo.sugestao.escolhida.modeloCodigo);
      }
    } catch (e) {
      setAvisoPlaca(e instanceof Error ? e.message : 'Falha na consulta de placa.');
    } finally {
      setBuscandoPlaca(false);
    }
  }

  async function adicionarFotos(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    e.target.value = '';
    const novas: Pendente[] = [];
    for (const arq of arquivos) {
      if (fotos.length + pendentes.length + novas.length >= MAX_FOTOS) {
        setMsg({ tipo: 'erro', texto: `Máximo de ${MAX_FOTOS} fotos por avaliação.` });
        break;
      }
      try {
        const blob = await comprimir(arq);
        novas.push({ chave: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) });
      } catch {
        setMsg({ tipo: 'erro', texto: `Não consegui abrir ${arq.name}.` });
      }
    }
    setPendentes((p) => [...p, ...novas]);
  }

  async function removerFoto(foto: Foto) {
    const { error } = await supabase.storage.from('fotos').remove([foto.caminho]);
    if (!error) await supabase.from('avaliacao_fotos').delete().eq('id', foto.id);
    if (error) setMsg({ tipo: 'erro', texto: 'Não consegui remover a foto.' });
    else setFotos((l) => l.filter((x) => x.id !== foto.id));
  }

  async function salvar() {
    setMsg(null);
    if (!dados.placa && !dados.modelo) {
      setMsg({ tipo: 'erro', texto: 'Coloque pelo menos a placa ou o modelo.' });
      return;
    }
    setSalvando(true);
    try {
      const q = id
        ? supabase.from('avaliacoes').update(dados).eq('id', id).select('id').single()
        : supabase.from('avaliacoes').insert(dados).select('id').single();
      const { data, error } = await q;
      if (error || !data) throw error ?? new Error('sem resposta');
      const novoId = data.id as string;

      let falhas = 0;
      const enviadas: Foto[] = [];
      for (const p of pendentes) {
        const caminho = `${lojaId}/${novoId}/${p.chave}.jpg`;
        const up = await supabase.storage.from('fotos').upload(caminho, p.blob, { contentType: 'image/jpeg' });
        if (up.error) {
          falhas++;
          continue;
        }
        const ins = await supabase.from('avaliacao_fotos').insert({ avaliacao_id: novoId, caminho }).select('id').single();
        if (ins.error) falhas++;
        else enviadas.push({ id: ins.data.id as string, caminho, url: p.url });
      }
      setFotos((l) => [...l, ...enviadas]);
      setPendentes([]);
      setSalvoComo(JSON.stringify(dados));
      setMsg(falhas ? { tipo: 'erro', texto: `Avaliação salva, mas ${falhas} foto(s) não subiram.` } : { tipo: 'ok', texto: 'Avaliação salva.' });

      if (!id) router.replace(`/avaliar/${novoId}`);
      router.refresh();
    } catch (err) {
      console.error(err);
      setMsg({ tipo: 'erro', texto: 'Não foi possível salvar. Confira a conexão e tente de novo.' });
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!id) return;
    if (!confirmarExclusao) {
      setConfirmarExclusao(true);
      setTimeout(() => setConfirmarExclusao(false), 4000);
      return;
    }
    if (fotos.length) await supabase.storage.from('fotos').remove(fotos.map((x) => x.caminho));
    const { error } = await supabase.from('avaliacoes').delete().eq('id', id);
    if (error) {
      setMsg({ tipo: 'erro', texto: 'Não foi possível excluir.' });
      return;
    }
    router.replace('/patio');
    router.refresh();
  }

  const segmentos: [string, number, string][] = [
    ['Compra (máximo)', Math.max(0, r.maximo), 'var(--blue)'],
    ['Reparos', r.reparos, 'var(--rep)'],
    ['Despesas', r.despesas, 'var(--desp)'],
    ['Comissão e impostos', r.comissao, 'var(--com)'],
    ['Sua margem', r.margem, 'var(--mar)'],
  ];

  const campo = (k: CampoNum, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const { className, ...resto } = extra;
    return (
      <label className={className}>
        {rotulo}
        <input type="number" inputMode="decimal" min={0} value={f[k]} onChange={set(k)} placeholder={OPCIONAIS.includes(k) ? '' : '0'} {...resto} />
      </label>
    );
  };

  return (
    <div className="grid">
      <div>
        <h1>{id ? 'Editar avaliação' : 'Nova avaliação'}</h1>
        <p className="note">{alterado ? 'Alterações não salvas.' : id ? 'Tudo salvo.' : 'Preencha e salve no pátio.'}</p>

        <section className="card">
          <h2>Veículo</h2>
          <div className="fields">
            <div className="wide">
              <label htmlFor="placa">Placa</label>
              <div className="plate">
                <div className="pb">
                  <span>BRASIL</span>
                  <span>BR</span>
                </div>
                <input id="placa" value={f.placa} onChange={set('placa')} maxLength={7} autoComplete="off" placeholder="ABC1D23" />
              </div>
              <div className="acts" style={{ marginTop: 10 }}>
                <button type="button" className="btn small" onClick={() => buscarPlaca()} disabled={buscandoPlaca || !placaValida(f.placa)}>
                  {buscandoPlaca ? 'Consultando…' : 'Buscar dados pela placa'}
                </button>
              </div>
              {avisoPlaca && (
                <p className="note" role="status" style={{ margin: '8px 0 0' }}>
                  {avisoPlaca}
                </p>
              )}
              {f.dados_placa && f.dados_placa.placa === f.placa && (
                <div className="fipe" style={{ marginTop: 10, marginBottom: 0 }}>
                  <p style={{ color: 'var(--ink)', fontSize: 15 }}>
                    <b>
                      {f.dados_placa.marca} {f.dados_placa.modelo}
                    </b>{' '}
                    · {f.dados_placa.anoTexto || '—'} · {f.dados_placa.cor || 'cor não informada'} · {f.dados_placa.combustivel}
                    {f.dados_placa.potencia ? ` · ${f.dados_placa.potencia}` : ''}
                    <br />
                    {f.dados_placa.municipio}/{f.dados_placa.uf}
                    {f.dados_placa.chassiFinal ? ` · chassi final ${f.dados_placa.chassiFinal}` : ''}
                    {f.dados_placa.importado ? ' · importado' : ''}
                  </p>
                  {f.dados_placa.versoesFipe.length > 1 && (
                    <>
                      <p>Mais de uma versão na FIPE. Escolha a do carro:</p>
                      {f.dados_placa.versoesFipe.map((v) => (
                        <button
                          key={v.codigoFipe}
                          type="button"
                          className="chip"
                          aria-pressed={f.codigo_fipe === v.codigoFipe}
                          disabled={buscandoPlaca}
                          onClick={() => aplicarVersao(f.dados_placa!, v)}
                          style={{ gridColumn: '1 / -1', textAlign: 'left' }}
                        >
                          {v.modelo} · {v.valorTexto}
                        </button>
                      ))}
                    </>
                  )}
                  {!f.dados_placa.versoesFipe.length &&
                    (alternativas.length ? (
                      <>
                        <p>
                          Versão FIPE escolhida pela descrição da placa
                          {f.fipe ? ` (${brl(num(f.fipe))})` : ''}. Não é essa? Toque na certa:
                        </p>
                        {alternativas.map((a) => (
                          <button
                            key={`${a.modeloCodigo}-${a.anoCodigo}`}
                            type="button"
                            className="chip"
                            aria-pressed={modeloEscolhido === a.modeloCodigo}
                            disabled={buscandoPlaca}
                            onClick={() => aplicarAlternativa(a)}
                            style={{ gridColumn: '1 / -1', textAlign: 'left' }}
                          >
                            {a.nome} · {a.anoCodigo.split('-')[0]}
                          </button>
                        ))}
                      </>
                    ) : (
                      <p>Não achei a versão FIPE desta placa. Use “Buscar na Tabela FIPE” abaixo.</p>
                    ))}
                </div>
              )}
            </div>
            <div className="wide">
              <button type="button" className="btn ghost small" onClick={() => setVerFipe((x) => !x)} aria-expanded={verFipe}>
                {verFipe ? 'Fechar busca FIPE' : 'Buscar na Tabela FIPE'}
              </button>
            </div>
            {verFipe && (
              <div className="wide">
                <FipeBusca onEscolher={aplicarFipe} />
              </div>
            )}
            <label className="wide">
              Marca e modelo
              <input value={f.modelo} onChange={set('modelo')} placeholder="Ex.: Fiat Argo Drive 1.3" />
            </label>
            {campo('ano', 'Ano', { inputMode: 'numeric', step: 1 })}
            {campo('km', 'Quilometragem', { inputMode: 'numeric', step: 1 })}
            {campo('fipe', 'Tabela FIPE (R$)')}
            {campo('preco_venda', 'Vou vender por (R$)')}
            {campo('valor_pedido', 'Vendedor está pedindo (R$)', { className: 'wide', placeholder: 'Opcional' })}
            {f.codigo_fipe && (
              <p className="note wide" style={{ margin: 0 }}>
                FIPE {f.codigo_fipe}
                {f.fipe_mes ? ` · ${f.fipe_mes}` : ''}{' '}
                {f.fipe_ano_codigo && (
                  <button type="button" className="btn ghost small" onClick={atualizarFipe} disabled={atualizandoFipe}>
                    {atualizandoFipe ? 'Consultando…' : 'Atualizar valor FIPE'}
                  </button>
                )}
              </p>
            )}
          </div>
        </section>

        <section className="card">
          <h2>Checklist</h2>
          {ITENS_CHECKLIST.map(({ chave, rotulo }) => {
            const i = f.checklist[chave];
            const reparo = !!i?.reparo;
            return (
              <div className="ck" key={chave}>
                <span>{rotulo}</span>
                <div className="seg" role="group" aria-label={rotulo}>
                  <button type="button" className="ok" aria-pressed={!reparo} onClick={() => marcar(chave, false)}>
                    OK
                  </button>
                  <button type="button" className="rep" aria-pressed={reparo} onClick={() => marcar(chave, true)}>
                    Reparo
                  </button>
                </div>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={50}
                  disabled={!reparo}
                  value={reparo && i?.custo ? String(i.custo) : ''}
                  onChange={(e) => custo(chave, e.target.value)}
                  placeholder="Custo R$"
                  aria-label={`Custo do reparo: ${rotulo}`}
                />
              </div>
            );
          })}
          <div className="ckt">
            <span>Total de reparos</span>
            <span>{brl(r.reparos)}</span>
          </div>
        </section>

        <section className="card">
          <h2>Despesas e metas</h2>
          <div className="fields">
            {campo('despesa_documentacao', 'Documentação (R$)')}
            {campo('despesa_transferencia', 'Vistoria e transferência (R$)')}
            {campo('despesa_estetica', 'Estética e higienização (R$)')}
            {campo('despesa_outras', 'Outras despesas (R$)')}
            {campo('comissao_pct', 'Comissão e impostos (% da venda)', { step: 0.5, max: 100 })}
            {campo('margem_pct', 'Margem que quero (% da venda)', { step: 0.5, max: 100 })}
          </div>
        </section>

        <section className="card">
          <h2>Fotos e observações</h2>
          <label className="btn ghost small file">
            Adicionar fotos
            <input type="file" accept="image/*" multiple onChange={adicionarFotos} />
          </label>
          <div className="fotos">
            {fotos.map((x, n) => (
              <figure key={x.id}>
                {x.url ? <img src={x.url} alt={`Foto ${n + 1}`} /> : null}
                <button type="button" onClick={() => removerFoto(x)} aria-label={`Remover foto ${n + 1}`}>
                  ×
                </button>
              </figure>
            ))}
            {pendentes.map((p) => (
              <figure key={p.chave}>
                <img src={p.url} alt="Foto ainda não salva" />
                <figcaption>não salva</figcaption>
                <button type="button" onClick={() => {
                    URL.revokeObjectURL(p.url);
                    setPendentes((l) => l.filter((x) => x.chave !== p.chave));
                  }} aria-label="Remover foto não salva">
                  ×
                </button>
              </figure>
            ))}
          </div>
          <label>
            Observações
            <textarea value={f.observacoes} onChange={set('observacoes')} placeholder="Detalhes que o checklist não cobre" />
          </label>
        </section>
      </div>

      <aside className="res" aria-label="Resultado">
        <div className="tag">
          <div className="stripe" />
          <div className="body">
            <p className="lbl">Pague no máximo</p>
            <p className={`big${r.maximo <= 0 && r.venda > 0 ? ' neg' : ''}`}>{r.venda > 0 ? brl(r.maximo) : '—'}</p>
            <p className="sub">
              {r.venda > 0 && fipe ? `${Math.round((r.maximo / fipe) * 100)}% da FIPE · ` : ''}
              margem-alvo de {pct(num(f.margem_pct), 1)}
            </p>
            <div className={`ver ${v.cls}`}>
              <b>{v.titulo}</b>
              <span>{v.texto}</span>
            </div>
            {r.venda > 0 && (
              <>
                <div className="bar" aria-hidden="true">
                  {segmentos.map(([n, valor, cor]) => (
                    <i key={n} style={{ width: `${Math.max(0, (valor / r.venda) * 100)}%`, background: cor }} />
                  ))}
                </div>
                <div className="leg">
                  {segmentos.map(([n, valor, cor]) => (
                    <div key={n}>
                      <span className="sw" style={{ background: cor }} />
                      <span>{n}</span>
                      <span>{brl(valor)}</span>
                    </div>
                  ))}
                  <div className="tot">
                    <span className="sw" />
                    <span>Preço de venda</span>
                    <span>{brl(r.venda)}</span>
                  </div>
                </div>
              </>
            )}
            {msg && (
              <p className={msg.tipo === 'erro' ? 'erro' : 'ok-msg'} role="status">
                {msg.texto}
              </p>
            )}
            <div className="acts">
              <button className="btn" type="button" onClick={salvar} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar no pátio'}
              </button>
              {id && (
                <button className="btn ghost" type="button" onClick={() => router.push('/avaliar')}>
                  Nova avaliação
                </button>
              )}
              {id && podeExcluir && (
                <button className="btn danger" type="button" onClick={excluir}>
                  {confirmarExclusao ? 'Confirmar exclusão' : 'Excluir'}
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      <div className="mini">
        <b>
          <small>Pague no máximo</small>
          {r.venda > 0 ? brl(r.maximo) : '—'}
        </b>
        <button className="btn small" type="button" onClick={salvar} disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </div>
  );
}
