import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Dias } from './Itinerario';
import { ciudadInicial, diasDelPlan, sumarEnOrden, nombrePais, horaCupo } from './planVisita';
import { FilaVisita, Paradas } from './ResultadoVisita';
import type { ItemPlan } from '../../api/viajesItinerario';
import { api } from '../../api';
import { traducir } from '../../i18n/idioma';

const fecha = '2026-10-07';
const parada = { nombre: 'Jardín', porque: 'Sus flores', minutos: 15 };
const paradas = [parada, { ...parada, nombre: 'Museo' }];
const item: ItemPlan = { fecha, hora: null, tipo: 'actividad', titulo: 'Jardín', lugar: 'Mérida', notas: null, link: null,
  moneda: null, monto_cents: null, origen: 'manual', fila_origen: null, id: 'primera' };

it('ciudad por día, por próxima visita o vacía, sin sustituir el país', () => {
  const plan = [{ ...item, fecha: '2026-10-01', lugar: 'Cancún' }, { ...item, fecha: '2026-10-06', lugar: null }, item];
  expect(ciudadInicial(plan, fecha, fecha)).toBe('Mérida');
  expect(ciudadInicial(plan, '2026-10-06', fecha)).toBe('');
  expect(ciudadInicial(plan, null, '2026-10-05')).toBe('Mérida');
  expect(ciudadInicial(plan, null, '2026-10-08')).toBe('');
  expect(ciudadInicial([], null, fecha)).toBe('');
  expect(ciudadInicial([{ ...item, lugar: 'a'.repeat(81) }], fecha, fecha)).toBe('');
  expect(nombrePais('MX', 'es')).toBe('México');
  expect(nombrePais(null, 'en')).toBe('');
  expect(diasDelPlan('2026-10-01', '2026-10-03', plan)).toEqual(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-06', fecha]);
  expect(diasDelPlan(null, null, [])).toEqual([]);
});

it('dos entradas, incluso sin lugar, y ninguna en el viaje cerrado', () => {
  const abrir = vi.fn();
  for (const estado of ['abierto', 'esperando_pagos', 'cerrado'] as const) {
    const html = renderToStaticMarkup(<FilaVisita estado={estado} pais="MX" abrir={abrir} />);
    expect(html.includes('Qué visitar')).toBe(estado !== 'cerrado');
  }
  const sinLugar = [{ ...item, lugar: null }];
  expect(renderToStaticMarkup(<Dias items={sinLugar} lectura visitar={abrir} />)).toContain('Qué visitar el mié 7 oct');
  expect(renderToStaticMarkup(<Dias items={sinLugar} lectura />)).not.toContain('Qué visitar');
  expect(renderToStaticMarkup(<Dias items={sinLugar} visitar={abrir} />)).not.toContain('Qué visitar');
});

it('permite quitar con dos paradas, nunca con una, y enlaza cada nombre con su ciudad', () => {
  const html = (n: number) => renderToStaticMarkup(<Paradas paradas={paradas.slice(0, n)} ciudad="Mérida" quitar={vi.fn()} />);
  expect(html(1)).not.toContain('Quitar');
  expect(html(2)).toContain('Quitar Museo');
  expect(html(2)).toContain('Jardín, ver en Google Maps');
  expect(html(2)).toContain('Jard%C3%ADn%2C%20M%C3%A9rida');
  expect(html(2)).toContain('Visita de 15 min');
});

it('alta en serie y relectura por día, origen y título antes de reanudar', async () => {
  const orden: string[] = [];
  const alta = vi.spyOn(api, 'agregarActividad').mockImplementation(async (_, a) => {
    orden.push(a.titulo);
    await Promise.resolve();
    orden.push('fin ' + a.titulo);
    return item;
  });
  const leer = vi.spyOn(api, 'getItinerario').mockImplementation(async () => {
    orden.push('leer');
    return { en_inicio: true, items: [item, { ...item, titulo: 'Museo', origen: 'excel' as const }, { ...item, titulo: 'Museo', fecha: '2026-10-08' }]
      .map(a => ({ ...a, realizado: false, puedo_editar: true })) };
  });
  try {
    const sumar = (reanudar: boolean) => sumarEnOrden('viaje', fecha, paradas, 'a'.repeat(80), reanudar, new AbortController().signal, vi.fn());
    await sumar(false);
    expect(orden).toEqual(['Jardín', 'fin Jardín', 'Museo', 'fin Museo']);
    orden.length = 0;
    await sumar(true);
    expect(orden).toEqual(['leer', 'Museo', 'fin Museo']);
    expect(alta.mock.calls[2]![1]).toEqual({ fecha, tipo: 'actividad', titulo: 'Museo', lugar: 'Museo, ' + 'a'.repeat(80), notas: 'Sus flores' });
    leer.mockRejectedValueOnce(new Error());
    await expect(sumar(true)).rejects.toThrow();
    expect(alta).toHaveBeenCalledTimes(3);
  } finally { vi.restoreAllMocks(); }
});

it('alta con lugar de más de 120 caracteres conserva sólo el nombre', async () => {
  const alta = vi.spyOn(api, 'agregarActividad').mockResolvedValue(item);
  try {
    const nombre = 'a'.repeat(80);
    for (const n of [38, 39]) {
      const ciudad = 'b'.repeat(n);
      await sumarEnOrden('viaje', fecha, [{ ...parada, nombre }], ciudad, false, new AbortController().signal, vi.fn());
      expect(alta.mock.calls.at(-1)![1].lugar).toBe(n === 38 ? nombre + ', ' + ciudad : nombre);
    }
  } finally { alta.mockRestore(); }
});

it('renovación en la zona del teléfono con la referencia de México', () => {
  const t = (s: string, ...args: unknown[]) => traducir(s, 'es', ...args);
  const fin = '2026-12-21T06:00:00.000Z';
  expect(horaCupo(fin, 'es', t, 'Europe/Paris')).toContain('07:00');
  expect(horaCupo(fin, 'es', t, 'America/Mexico_City')).toBe('Puedes pedir más a las 00:00, hora de la Ciudad de México.');
  expect(horaCupo(fin, 'es', t, 'Europe/Paris')).toContain('Ciudad de México');
});

it('separa sólo el prefijo exacto del sitio en el día, en las filas y en la búsqueda', () => {
  for (const [titulo, lugar, ciudad] of [
    ['Musée des Confluences', 'Musée des Confluences, Lyon', 'Lyon'],
    ['Musée des Confluences', 'Lyon', 'Lyon'],
    ['Museo, anexo', 'Museo, anexo, Washington, D.C.', 'Washington, D.C.'],
    ['Museo', 'Museo Norte, Lima', 'Museo Norte, Lima'],
  ] as const) {
    const fila = { ...item, titulo, lugar };
    expect(ciudadInicial([fila], fecha, fecha)).toBe(ciudad);
    for (const lectura of [false, true]) {
      const html = renderToStaticMarkup(<Dias items={[fila, { ...item, lugar: 'Jardín, Florencia' }]} lectura={lectura} />);
      expect(html).toContain(' · ' + ciudad + '</time>');
      expect(html).toContain('class="vjc-arroba">Florencia</div>');
      expect(html).not.toContain('class="vjc-arroba">' + titulo + ', ');
      if (lectura) expect(html).toContain(encodeURIComponent(lugar));
    }
  }
});
