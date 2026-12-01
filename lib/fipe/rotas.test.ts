import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErroRota, interpretarCaminho, normalizarHistorico, normalizarOpcoes, normalizarPreco, normalizarReferencias, valorParaNumero } from './rotas';

// Respostas reais da API v2 (consultadas em dez/2026)
const PRECO = {
  vehicleType: 1,
  price: 'R$ 86.170,00',
  brand: 'VW - VolksWagen',
  model: 'AMAROK High.CD 2.0 16V TDI 4x4 Dies. Aut',
  modelYear: 2014,
  fuel: 'Diesel',
  codeFipe: '005340-6',
  referenceMonth: 'dezembro de 2026',
  fuelAcronym: 'D',
};
const HISTORICO = {
  vehicleType: 1,
  brand: 'VW - VolksWagen',
  model: 'AMAROK High.CD 2.0 16V TDI 4x4 Dies. Aut',
  modelYear: 2014,
  fuel: 'Diesel',
  codeFipe: '005340-6',
  fuelAcronym: 'D',
  priceHistory: [
    { price: 'R$ 84.753,00', month: 'outubro de 2026', reference: '338' },
    { price: 'R$ 86.170,00', month: 'dezembro de 2026', reference: '340' },
    { price: 'R$ 85.386,00', month: 'novembro de 2026', reference: '339' },
  ],
};

test('valor em texto vira número', () => {
  assert.equal(valorParaNumero('R$ 86.170,00'), 86170);
  assert.equal(valorParaNumero('R$ 1.234.567,89'), 1234567.89);
  assert.equal(valorParaNumero(undefined), 0);
});

test('rotas de navegação', () => {
  assert.equal(interpretarCaminho(['carros', 'marcas']).origem, '/cars/brands');
  assert.equal(interpretarCaminho(['motos', 'marcas', '80', 'modelos']).origem, '/motorcycles/brands/80/models');
  assert.equal(interpretarCaminho(['carros', 'marcas', '59', 'modelos', '5940', 'anos']).origem, '/cars/brands/59/models/5940/years');
  assert.equal(interpretarCaminho(['carros', 'marcas', '59', 'anos', '2014-3', 'modelos']).origem, '/cars/brands/59/years/2014-3/models');
  assert.equal(interpretarCaminho(['referencias']).origem, '/references');
});

test('rotas de preço e cache por referência', () => {
  const atual = interpretarCaminho(['carros', 'codigo', '005340-6', 'anos', '2014-3']);
  assert.equal(atual.origem, '/cars/005340-6/years/2014-3');
  assert.equal(atual.ttl, 12 * 3600);
  assert.equal(atual.chave, '/cars/005340-6/years/2014-3?ref=atual');
  const fechada = interpretarCaminho(['carros', 'codigo', '005340-6', 'anos', '2014-3'], '339');
  assert.equal(fechada.referencia, 339);
  assert.equal(fechada.ttl, 365 * 24 * 3600);
  assert.equal(interpretarCaminho(['carros', 'codigo', '005340-6', 'anos', '32000-1', 'historico']).origem, '/cars/005340-6/years/32000-1/history');
});

test('entradas inválidas são recusadas', () => {
  for (const c of [
    ['avioes', 'marcas'],
    ['carros', 'marcas', 'abc', 'modelos'],
    ['carros', 'codigo', '5340-6', 'anos'],
    ['carros', 'codigo', '005340-6', 'anos', '2014'],
    ['carros', 'marcas', '59', 'modelos', '5940', 'anos', '2014-3', 'extra'],
    ['carros', '..', 'marcas'],
    ['toString', 'marcas'],
    ['carros', '%E0%A4%A'],
    [],
  ]) {
    assert.throws(() => interpretarCaminho(c), ErroRota, c.join('/'));
  }
  assert.throws(() => interpretarCaminho(['carros', 'marcas'], '12a'), ErroRota);
});

test('normaliza opções, referências e preço', () => {
  assert.deepEqual(normalizarOpcoes([{ code: '59', name: 'VW - VolksWagen' }]), [{ codigo: '59', nome: 'VW - VolksWagen' }]);
  assert.deepEqual(normalizarOpcoes({ models: [{ code: 1, name: 'X' }] }), [{ codigo: '1', nome: 'X' }]);
  assert.deepEqual(normalizarReferencias([{ code: '339', month: 'novembro/2026' }]), [{ codigo: 339, mes: 'novembro/2026' }]);
  const p = normalizarPreco('carros', PRECO);
  assert.equal(p.valor, 86170);
  assert.equal(p.anoModelo, 2014);
  assert.equal(p.zeroKm, false);
  assert.equal(p.codigoFipe, '005340-6');
  assert.equal(normalizarPreco('carros', { ...PRECO, modelYear: 32000 }).anoModelo, null);
});

test('histórico ordenado e variação', () => {
  const h = normalizarHistorico('carros', HISTORICO);
  assert.deepEqual(h.historico.map((x) => x.referencia), [340, 339, 338]);
  assert.equal(h.historico[0].valor, 86170);
  assert.equal(h.variacaoPct!.toFixed(2), '1.67'); // 84.753 → 86.170
});
