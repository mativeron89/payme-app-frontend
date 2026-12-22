import { expect, it } from 'vitest';
import { planHoy, relojLocal } from './planHoy';
import type { Renglon } from '../../api/viajesItinerario';

const fecha = '2026-10-05';
const fila = (hora: string | null, realizado = false, dia = fecha): Renglon => ({
  id: 'a', titulo: 'Paseo', hora, realizado, fecha: dia, tipo: 'actividad', puedo_editar: false, origen: 'manual',
  lugar: null, notas: null, moneda: null, link: null, monto_cents: null, fila_origen: null,
});
const ver = (items: Renglon[], hora = '11:30', en_inicio: unknown = true) =>
  planHoy({ items, en_inicio: en_inicio as boolean }, { fecha_local: fecha, hora_local: hora });

it('reloj del teléfono, sin UTC y con dos cifras', () => {
  expect(relojLocal(new Date(2026, 9, 5, 0, 7))).toEqual({ fecha_local: fecha, hora_local: '00:07' });
});
it('sólo hoy y sólo con preferencia afirmativa, sin hora al final y sin cambiar el plan', () => {
  const items = [fila(null), fila('12:00'), fila('11:00'), fila('11:30', true, '2026-10-06')];
  expect(ver(items).map(a => a.hora)).toEqual(['11:30', '12:30', null]);
  expect(items.map(a => a.hora)).toEqual([null, '12:00', '11:00', '11:30']);
  for (const x of [false, null, 'true', 1, undefined]) expect(planHoy({ items, en_inicio: x as boolean },
    { fecha_local: fecha, hora_local: '11:30' })).toEqual([]);
  expect(ver([fila(null, false, '2026-10-06')])).toEqual([]);
});
it.each([['10:59', 0], ['11:00', 0], ['11:01', 1], ['14:00', 180], ['14:01', 0]] as const)(
  'atraso a las %s, sin adelantar y con límites inclusivos', (hora, atraso) => {
    const plan = ver([fila('11:00'), fila('13:00')], hora);
    expect(plan[0]?.atraso).toBe(atraso || null);
    expect(plan[0]?.hora).toBe(atraso ? hora : '11:00');
    expect(plan[1]?.hora).toBe(atraso === 180 ? '16:00' : atraso ? '13:01' : '13:00');
  });
it('posterior marcada frena, anterior y sin hora no frenan, tope 23:59 y hora igual no se mueve', () => {
  expect(ver([fila('11:00'), fila('11:01', true)])[0]?.hora).toBe('11:00');
  expect(ver([fila('10:00', true), fila('11:00'), fila('11:00'), fila('23:50'), fila(null, true)])
    .map(a => a.hora)).toEqual(['10:00', '11:00', '11:30', '23:59', null]);
});
