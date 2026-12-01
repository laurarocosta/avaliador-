import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acharMarca, anosParaTentar, pontuarModelo, rankearModelos } from './casamento';

const MARCAS = [
  { codigo: '21', nome: 'Fiat' },
  { codigo: '23', nome: 'GM - Chevrolet' },
  { codigo: '25', nome: 'Honda' },
  { codigo: '26', nome: 'Hyundai' },
  { codigo: '39', nome: 'Mercedes-Benz' },
  { codigo: '56', nome: 'Toyota' },
  { codigo: '59', nome: 'VW - VolksWagen' },
  { codigo: '13', nome: 'Citroën' },
];

test('acha a marca da FIPE', () => {
  assert.equal(acharMarca(MARCAS, 'TOYOTA')?.codigo, '56');
  assert.equal(acharMarca(MARCAS, 'Volkswagen')?.codigo, '59');
  assert.equal(acharMarca(MARCAS, 'VW')?.codigo, '59');
  assert.equal(acharMarca(MARCAS, 'CHEVROLET')?.codigo, '23');
  assert.equal(acharMarca(MARCAS, 'GM')?.codigo, '23');
  assert.equal(acharMarca(MARCAS, 'M.BENZ')?.codigo, '39');
  assert.equal(acharMarca(MARCAS, 'CITROEN')?.codigo, '13');
  assert.equal(acharMarca(MARCAS, 'Lamborghini'), null);
});

test('Hilux SW4 SRV (caso real da placa QLI1105)', () => {
  const modelos = [
    { codigo: '1', nome: 'Hilux CD SRV 4x4 2.7 16V Flex Aut.' },
    { codigo: '2', nome: 'Hilux SW4 SR 4x2 2.7 16V Flex Aut.' },
    { codigo: '3', nome: 'Hilux SW4 SRV 4x4 2.7 16V Flex Aut. 7L' },
    { codigo: '4', nome: 'Corolla XEi 2.0 Flex 16V Aut.' },
    { codigo: '5', nome: 'Etios HB XS 1.3 Flex 16V 5p Mec.' },
  ];
  const r = rankearModelos([{ anoCodigo: '2018-1', modelos }], 'HILUX SWSRVA2HF');
  assert.equal(r[0].modeloCodigo, '3');
  assert.ok(!r.some((c) => c.modeloCodigo === '4' || c.modeloCodigo === '5'), 'outros modelos ficam de fora');
});

test('outros formatos comuns da placa', () => {
  assert.ok(pontuarModelo('ONIX HATCH LT 1.0 8V FlexPower 5p Mec.', 'ONIX 10MT LT') > pontuarModelo('ONIX HATCH LS 1.0 8V FlexPower 5p Mec.', 'ONIX 10MT LT'));
  assert.ok(pontuarModelo('HB20 Comfort 1.0 Flex 12V', 'HB20 1.0M COMFOR') > pontuarModelo('HB20 Vision 1.0 Flex 12V', 'HB20 1.0M COMFOR'));
  assert.equal(pontuarModelo('Corolla XEi 2.0 Flex 16V Aut.', 'HILUX SWSRVA2HF'), 0);
});

test('anos a tentar pelo combustível', () => {
  assert.deepEqual(anosParaTentar(2018, 'Gasolina'), ['2018-1', '2019-1']);
  assert.deepEqual(anosParaTentar(2018, 'Diesel'), ['2018-3', '2019-3']);
  assert.deepEqual(anosParaTentar(1986, 'Álcool'), ['1986-2', '1986-1', '1987-2', '1987-1']);
  assert.deepEqual(anosParaTentar(2020, 'Alcool/Gasolina'), ['2020-1', '2021-1']);
  assert.deepEqual(anosParaTentar(null, 'Gasolina'), []);
});
