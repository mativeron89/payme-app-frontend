import { expect, it, vi } from 'vitest';
import { EN } from '../en';
vi.mock('./queVisitar', () => ({ EN_VISITA: {} }));

it('Qué visitar no pisa claves y conserva la frase de privacidad', async () => {
  const { EN_VISITA } = await vi.importActual<typeof import('./queVisitar')>('./queVisitar');
  expect(Object.keys(EN_VISITA).filter(k => Object.hasOwn(EN, k))).toEqual([]);
  expect(EN_VISITA['Uso tu ubicación sólo para armar este recorrido. PayMe no la guarda.'])
    .toBe('I use your location only to build this route. PayMe doesn’t store it.');
  expect(EN_VISITA['© colaboradores de OpenStreetMap']).toBe('© OpenStreetMap contributors');
  expect(EN_VISITA['Gastronomía']).toBe('Food and drink');
  expect(EN_VISITA['Transporte público']).toBe('Public transit');
  expect(EN['Mañana']).toBe('Morning');
});
