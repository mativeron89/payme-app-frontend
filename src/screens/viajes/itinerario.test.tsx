import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { traducir } from '../../i18n/idioma';
import { EN_ITINERARIO } from '../../i18n/viajes/itinerario';
import { FilaItinerario, resumenProximo, Dias } from './Itinerario';
import { corregir, opcionesDeDuda } from './dudasPlan';
import type { Actividad, Duda } from '../../api/viajesItinerario';

const t = (s: string, ...args: unknown[]) => traducir(s, 'es', ...args);
const vuelo: Actividad = { fecha: '2027-01-03', hora: '08:40', tipo: 'transporte', titulo: 'Vuelo', lugar: 'Cancún', notas: null,
  moneda: 'USD', monto_cents: 500, origen: 'excel', fila_origen: 2, link: 'https://reservas.example.com/plan' };
const dudas: Duda[] = [{ fila: 2, columna: 1, motivo: 'fecha_invalida' }, { fila: 3, columna: 1, motivo: 'fecha_heredada', fila_fecha: 2 },
  { fila: 4, columna: 2, motivo: 'hora_o_monto' }, { fila: 5, columna: 4, motivo: 'link_invalido' }];

describe('Itinerario', () => {
  it('ofrece sólo las correcciones de la última vista y de su columna', () => {
    expect(opcionesDeDuda(dudas[0]!)).toEqual(['usar_fecha', 'dejar_fuera']);
    expect(opcionesDeDuda(dudas[2]!)).toEqual(['usar_como']);
    expect(opcionesDeDuda(dudas[3]!)).toEqual(['sin_valor', 'dejar_fuera']);
    expect(opcionesDeDuda({ fila: 3, columna: 1, motivo: 'sin_actividad' })).toEqual(['dejar_fuera']);
    expect(corregir(dudas, [], { accion: 'usar_fecha', fecha: vuelo.fecha, fila: 9, columna: 1 })).toEqual([]);
    expect(corregir(dudas, [], { accion: 'usar_como', fila: 5, columna: 4, tipo: 'hora' })).toEqual([]);
    const r = corregir(dudas, [], { accion: 'usar_fecha', fecha: vuelo.fecha, fila: 3, columna: 1 });
    expect(r).toEqual([{ accion: 'usar_fecha', fecha: vuelo.fecha, fila: 2, columna: 1 }]);
    expect(corregir(dudas, r, { accion: 'dejar_fuera', fila: 2 })).toEqual([{ accion: 'dejar_fuera', fila: 2 }]);
  });
  it('oculta la fila sin permiso y con cero actividades', () => {
    for (const resumen of [null, { total: 0 }]) {
      expect(renderToStaticMarkup(<FilaItinerario id="x" resumen={resumen} abrir={() => {}} />)).toBe('');
    }
  });
  it('usa la fecha local, omite la hora ausente y muestra el total tras el último día', () => {
    const proximo = (dia: number, a = vuelo) => resumenProximo([a], new Date(2027, 0, dia, 0, 5), 'es', t);
    expect(proximo(3)).toBe('Hoy 08:40 · Vuelo');
    expect(proximo(2)).toBe('Mañana 08:40 · Vuelo');
    expect(proximo(1)).toBe('3 ene · Vuelo');
    expect(proximo(3, { ...vuelo, hora: null })).toBe('Hoy · Vuelo');
    expect(proximo(4)).toBe('1 actividad');
  });
  it('muestra la fecha, el lugar, la moneda y el dominio con salida protegida', () => {
    const html = renderToStaticMarkup(<Dias items={[vuelo]} />);
    const sinDestino = renderToStaticMarkup(<Dias items={[{ ...vuelo, moneda: null, monto_cents: 1730 }]} />);
    expect(sinDestino).toContain('17.30');
    expect(sinDestino).not.toContain('USD');
    for (const texto of ['Dom 3 ene · Cancún', 'USD', 'reservas.example.com', 'target="_blank"', 'rel="noopener noreferrer"']) expect(html).toContain(texto);
  });
  it('traduce al EN todas las frases de esta pantalla', () => {
    for (const [es, en] of Object.entries(EN_ITINERARIO)) expect(traducir(es, 'en')).toBe(en);
    expect(traducir('Esto encontré', 'en')).toBe('Here’s what I found');
    expect(traducir('Subir Excel', 'en')).toBe('Upload Excel');
  });
});

it('explica el cupo, el vencimiento y el límite sin revelar el error del servidor', async () => {
  const { mensajePlan } = await import('./ImportarPlan');
  const { MockApiError } = await import('../../api/mock/mockApi');
  const mensaje = (status: number, code: string) => mensajePlan(new MockApiError(status, code), t);
  expect(mensaje(403, 'viaje_not_creator')).toEqual(['No pudimos guardarlo. Prueba de nuevo.']);
  expect(mensaje(409, 'viaje_closed')).toEqual(['Este viaje ya se cerró.']);
  expect(mensaje(409, 'itinerario_lleno')).toEqual(['El itinerario llega a 300 actividades. Quita filas de la planilla y vuelve a importarla.']);
  expect(mensaje(404, 'importacion_no_encontrada')).toEqual(mensaje(410, 'importacion_vencida'));
  expect(mensaje(400, 'planilla_hoja')).toEqual(mensaje(413, 'planilla_muy_grande'));
  for (const code of ['planilla_ocupado', 'itinerario_muchas_consultas', 'itinerario_cupo']) {
    expect(mensaje(429, code)).toEqual(['Muchos intentos seguidos', 'Prueba de nuevo en unos minutos.']);
  }
});
