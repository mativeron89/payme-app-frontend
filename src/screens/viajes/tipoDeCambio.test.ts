import { expect, it } from 'vitest';
import { leerTipo, micros } from './tipoDeCambio';

it.each([
  [' $ 20,50 ', '20.5', 20500000n], ['1,250', '1.25', 1250000n],
  ['000021.395900', '21.3959', 21395900n], ['100000.000000', '100000', 100000000000n],
  ['0.000001', '0.000001', 1n], ['17.829917', '17.829917', 17829917n],
] as const)('normaliza %s sin perder precisión', (texto, tasa, valor) => {
  expect(leerTipo(texto)).toEqual({ tasa, valor });
  expect(micros(tasa)).toBe(valor);
});
it.each(['0', '', '000000.000', 'abc', '€21', '1e2', '.5', '1.', '.1.1', '1,2.3', '1,2,3',
  '1.1234567', '100000.000001', '100001', '-3', '+2', '$$1', '1$', '0000001'])('rechaza «%s»', texto => {
  expect(leerTipo(texto)).toHaveProperty('error');
});
it.each([1, null, ' 1', '1 ', '1,25', '$2', '1e2', '100000.000001', '1.0000000'])('contrato estricto %s', valor => {
  expect(micros(valor)).toBeNull();
});
