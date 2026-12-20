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

it('aclara que las columnas sin usar no se agregan al viaje', async () => {
  const { EN_ITINERARIO } = await vi.importActual<typeof import('./itinerario')>('./itinerario');
  expect(EN_ITINERARIO['Lo que no se usa no se agrega al viaje.']).toBe('Unused columns aren’t added to the trip.');
});
