import { expect, it, vi } from 'vitest';
import { EN } from '../en';

// Comparamos con el diccionario completo antes de esparcir las claves de Itinerario.
vi.mock('./itinerario', () => ({ EN_ITINERARIO: {} }));

it('ninguna clave de Itinerario pisa otra traducción en EN', async () => {
  const { EN_ITINERARIO } = await vi.importActual<typeof import('./itinerario')>('./itinerario');
  expect(EN['Mañana']).toBe('Morning');
  expect(EN_ITINERARIO['Ver en Google Maps']).toBe('Open in Google Maps');
  const pisadas = Object.entries(EN_ITINERARIO).filter(([es, en]) => Object.hasOwn(EN, es) && EN[es] !== en);
  expect(pisadas).toEqual([]);
});

it('mantiene el título de las columnas sin usar', async () => {
  const { EN_ITINERARIO } = await vi.importActual<typeof import('./itinerario')>('./itinerario');
  expect(EN_ITINERARIO['No se usa · {0}']).toBe('Not used · {0}');
});
