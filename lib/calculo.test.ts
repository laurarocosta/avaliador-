import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcular, diasNoPatio, lucroDoCarro, mudancaDeStatus, num, resumoPatio, totalReparos } from './calculo';
import type { Avaliacao } from './tipos';

const base: Avaliacao = {
  id: '1',
  loja_id: 'l',
  criado_por: null,
  placa: 'QWE1A23',
  modelo: 'Chevrolet Onix LT 1.0',
  ano: 2020,
  km: 68000,
  fipe: 64000,
  codigo_fipe: null,
  fipe_ano_codigo: null,
  fipe_mes: null,
  dados_placa: null,
  preco_venda: 69900,
  valor_pedido: 52000,
  checklist: { pneus: { reparo: true, custo: 1200 }, lataria: { reparo: true, custo: 800 }, motor: { reparo: false, custo: 5000 } },
  despesa_documentacao: 350,
  despesa_transferencia: 250,
  despesa_estetica: 400,
  despesa_outras: 0,
  comissao_pct: 3,
  margem_pct: 12,
  observacoes: '',
  status: 'avaliado',
  valor_pago: null,
  vendido_por: null,
  comprado_em: null,
  vendido_em: null,
  criado_em: '',
  atualizado_em: '',
};

test('num aceita formato brasileiro e de input', () => {
  assert.equal(num('68.500,50'), 68500.5);
  assert.equal(num('3.5'), 3.5);
  assert.equal(num(''), 0);
  assert.equal(num(null), 0);
  assert.equal(num('abc'), 0);
});

test('reparos ignoram itens marcados como OK', () => {
  assert.equal(totalReparos(base.checklist), 2000);
});

test('preço máximo do exemplo', () => {
  const r = calcular(base);
  assert.equal(Math.round(r.maximo), 56415);
  assert.equal(Math.round(r.lucroNoPedido!), 12803);
  assert.equal(r.veredito, 'da_negocio');
});

test('vereditos', () => {
  assert.equal(calcular({ ...base, preco_venda: null }).veredito, 'sem_venda');
  assert.equal(calcular({ ...base, valor_pedido: null }).veredito, 'sem_pedido');
  assert.equal(calcular({ ...base, valor_pedido: 60000 }).veredito, 'apertado');
  assert.equal(calcular({ ...base, valor_pedido: 70000 }).veredito, 'nao_compensa');
  assert.equal(calcular({ ...base, margem_pct: 100 }).veredito, 'nao_fecha');
});

test('dias no pátio', () => {
  const hoje = new Date('2026-12-10T12:00:00');
  assert.equal(diasNoPatio({ comprado_em: '2026-12-01', vendido_em: null }, hoje), 9);
  assert.equal(diasNoPatio({ comprado_em: '2026-12-01', vendido_em: '2026-12-05' }, hoje), 4);
  assert.equal(diasNoPatio({ comprado_em: null, vendido_em: null }, hoje), null);
});

test('lucro de carro vendido usa o preço real de venda', () => {
  const vendido = { ...base, status: 'vendido' as const, valor_pago: 50000, vendido_por: 68000 };
  // 68000 - 3% (2040) - reparos 2000 - despesas 1000 - pago 50000
  assert.equal(lucroDoCarro(vendido), 12960);
});

test('mudança de status preenche datas e valor pago', () => {
  const p = mudancaDeStatus(base, 'comprado', '2026-12-01');
  assert.deepEqual(p, { status: 'comprado', comprado_em: '2026-12-01', vendido_em: null, valor_pago: 52000 });
  const v = mudancaDeStatus({ ...base, comprado_em: '2026-11-20', valor_pago: 50000 }, 'vendido', '2026-12-01');
  assert.deepEqual(v, { status: 'vendido', comprado_em: '2026-11-20', vendido_em: '2026-12-01' });
  const n = mudancaDeStatus({ ...base, comprado_em: '2026-11-20' }, 'nao_fechou', '2026-12-01');
  assert.equal(n.comprado_em, null);
});

test('resumo do pátio', () => {
  const hoje = new Date('2026-12-10T12:00:00');
  const lista: Avaliacao[] = [
    { ...base, id: 'a', status: 'a_venda', valor_pago: 50000, comprado_em: '2026-12-01' },
    { ...base, id: 'b', status: 'vendido', valor_pago: 50000, vendido_por: 68000, comprado_em: '2026-11-01', vendido_em: '2026-11-20' },
    { ...base, id: 'c', status: 'avaliado' },
  ];
  const r = resumoPatio(lista, hoje);
  assert.equal(r.noPatio, 1);
  assert.equal(r.dinheiroParado, 53000);
  assert.equal(r.lucroVendidos, 12960);
  assert.equal(r.diasMedios, 9);
});
