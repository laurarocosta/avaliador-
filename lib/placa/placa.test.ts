import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anoDoModelo, escolherAnoFipe, limparPlaca, normalizarPlaca, placaValida } from './placa';

// Resposta real da API (exemplo da documentação, consultada em dez/2026)
const RESPOSTA = {
  plate: 'ABC1234',
  brand: 'Volkswagen',
  model: 'SANTANA CG',
  year: '1986',
  color: 'Vermelha',
  power: '94 cv',
  fuel: 'Álcool',
  chassis: '*****P246344',
  state: 'PR',
  city: 'LOBATO',
  imported: false,
  segment: 'Auto',
  fipePrices: [{ codeFipe: '005102-0', model: 'Santana CS/CD/CG', price: 'R$ 8.848,00' }],
};

test('valida placas antigas e Mercosul', () => {
  assert.equal(limparPlaca(' abc-1234 '), 'ABC1234');
  assert.ok(placaValida('ABC1234'));
  assert.ok(placaValida('abc1d23'));
  assert.ok(placaValida('QWE-1A23'));
  for (const p of ['AB1234', 'ABCD123', 'ABC12345', '1234ABC', '']) assert.equal(placaValida(p), false, p);
});

test('ano do modelo', () => {
  assert.equal(anoDoModelo('1986'), 1986);
  assert.equal(anoDoModelo('2019/2020'), 2020);
  assert.equal(anoDoModelo(''), null);
  assert.equal(anoDoModelo('abc'), null);
});

test('normaliza a resposta da placa', () => {
  const d = normalizarPlaca(RESPOSTA, new Date('2026-12-01T12:00:00Z'));
  assert.equal(d.placa, 'ABC1234');
  assert.equal(d.marca, 'Volkswagen');
  assert.equal(d.ano, 1986);
  assert.equal(d.chassiFinal, 'P246344');
  assert.equal(d.municipio, 'LOBATO');
  assert.equal(d.uf, 'PR');
  assert.deepEqual(d.versoesFipe, [{ codigoFipe: '005102-0', modelo: 'Santana CS/CD/CG', valor: 8848, valorTexto: 'R$ 8.848,00' }]);
  assert.equal(d.consultadoEm, '2026-12-01T12:00:00.000Z');
  assert.deepEqual(normalizarPlaca({ ...RESPOSTA, fipePrices: [{ codeFipe: 'x' }] }).versoesFipe, []);
  assert.throws(() => normalizarPlaca(null));
});

test('escolhe o ano FIPE certo', () => {
  const anos = [
    { codigo: '2021-1', nome: '2021 Gasolina' },
    { codigo: '2020-2', nome: '2020 Álcool' },
    { codigo: '2020-1', nome: '2020 Gasolina' },
    { codigo: '2020-3', nome: '2020 Diesel' },
  ];
  assert.equal(escolherAnoFipe(anos, 2020, 'Álcool'), '2020-2');
  assert.equal(escolherAnoFipe(anos, 2020, 'Diesel'), '2020-3');
  assert.equal(escolherAnoFipe(anos, 2020, 'Flex'), '2020-1');
  assert.equal(escolherAnoFipe(anos, 2021, ''), '2021-1');
  assert.equal(escolherAnoFipe(anos, 2019, 'Flex'), null);
  assert.equal(escolherAnoFipe(anos, null), null);
});
