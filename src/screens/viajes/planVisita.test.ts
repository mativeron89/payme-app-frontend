import { expect, it } from 'vitest';
import { duracionExacta, duracionVisita, planVisible } from './planVisita';

const recorrido = {
  paradas: [...'ABCDE'].map((nombre, i) => ({ nombre, porque: 'Ejemplo', minutos: (i + 1) * 10 })),
  traslados: [[0, 12, 13, 14, 15], [21, 0, 23, 24, 25], [31, 32, 0, 34, 35], [41, 42, 43, 0, 45], [51, 52, 53, 54, 0]],
  restantes_hoy: 4, renueva_en: '2026-10-06T06:00:00Z',
};

it('conserva los índices originales, lee de origen a destino y sólo suma lo visible', () => {
  for (const [quitadas, nombres, tramos, total] of [
    [[], 'ABCDE', [12, 23, 34, 45], 264],
    [[0], 'BCDE', [23, 34, 45], 242],
    [[2], 'ABDE', [12, 24, 45], 201],
    [[4], 'ABCD', [12, 23, 34], 169],
    [[1, 2], 'ADE', [14, 45], 159],
    [[3, 1], 'ACE', [13, 35], 138],
    [[0, 1, 3, 4], 'C', [], null],
  ] as const) {
    const plan = planVisible(recorrido, quitadas);
    expect(plan.paradas.map(p => p.nombre).join('')).toBe(nombres);
    expect(plan.tramos).toEqual(tramos);
    expect(duracionVisita(plan.paradas, plan.tramos).total).toBe(total);
  }
});

it('un tramo sin ruta impide el total sólo mientras se ve y conserva los otros tiempos', () => {
  const parcial = { ...recorrido, traslados: recorrido.traslados.map(f => f.map(n => n === 23 ? null : n)) };
  const completo = planVisible(parcial, []);
  expect(completo.tramos).toEqual([12, null, 34, 45]);
  expect(duracionVisita(completo.paradas, completo.tramos)).toEqual({ visita: 150, traslado: null, total: null });
  const reducido = planVisible(parcial, [2]);
  expect(duracionVisita(reducido.paradas, reducido.tramos)).toEqual({ visita: 120, traslado: 81, total: 201 });
  expect(planVisible({ ...recorrido, traslados: null }, []).tramos).toEqual([null, null, null, null]);
});

it('a los 90 minutos el tramo pasa a horas y minutos', () => {
  expect([1, 60, 89, 90, 120, 132].map(n => duracionExacta(n)))
    .toEqual(['1 min', '60 min', '89 min', '1 h 30 min', '2 h', '2 h 12 min']);
});
