import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Dias } from './Itinerario';
import { ciudadInicial, diasDelPlan, sumarEnOrden, nombrePais, horaCupo } from './planVisita';
import { FilaVisita, Paradas, PieMapa } from './ResultadoVisita';
import type { ItemPlan } from '../../api/viajesItinerario';
import { mapaVisita } from './recorrido';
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
  const html = (n: number) => renderToStaticMarkup(<Paradas como="a_pie" tiempos={[]} tramos={[]} paradas={paradas.slice(0, n)} ciudad="Mérida" quitar={vi.fn()} />);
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

it('el transporte enlaza dentro de la lista sin contar viajes como paradas y pasa al pie al quitar', () => {
  const todas = [...paradas, { ...parada, nombre: 'Plaza' }];
  for (const visibles of [todas, [todas[0]!, todas[2]!], [todas[2]!]]) {
    const { pie, tramos } = mapaVisita(visibles, 'Mérida', 'transporte');
    const html = renderToStaticMarkup(<>
      <Paradas como="transporte" tiempos={[]} paradas={visibles} tramos={tramos} ciudad="Mérida" quitar={vi.fn()} />
      <PieMapa tramos={pie} />
    </>);
    expect(html.match(/<li>/g)).toHaveLength(visibles.length);
    expect(html).toContain(visibles.length * 15 + ' min de visita');
    expect(html).not.toContain('No incluye los traslados.');
    expect(html).not.toContain('waypoints');
    expect(html.match(/travelmode=transit/g)).toHaveLength(visibles.length === 3 ? 2 : 1);
    expect(html.includes('visita-mapas')).toBe(visibles.length < 3);
    if (visibles.length === 3) {
      expect(html.match(/<\/li><li role="presentation" class="visita-separador"><a class="visita-tramo"/g)).toHaveLength(2);
      expect(html).toContain('Cómo llegar de Jardín a Museo en transporte público');
      expect(html).toContain('Cómo llegar de Museo a Plaza en transporte público');
      expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(5);
    } else {
      expect(html).not.toContain('Cómo llegar');
      expect(html).not.toContain('Museo');
    }
  }
});

it('las búsquedas, rutas y altas usan la ciudad de cada parada o la del recorrido', async () => {
  const visibles = [{ ...paradas[0]!, ciudad: 'Norte' }, { ...paradas[1]!, ciudad: null }];
  const ruta = new URL(mapaVisita(visibles, 'Centro', 'auto').pie[0]!).searchParams;
  expect(ruta.get('origin')).toBe('Jardín, Norte');
  expect(ruta.get('destination')).toBe('Museo, Centro');
  const html = renderToStaticMarkup(<Paradas como="auto" tiempos={[12]} tramos={[]} paradas={visibles} ciudad="Centro" quitar={vi.fn()} />);
  expect(html).toContain(encodeURIComponent('Jardín, Norte'));
  expect(html).toContain(encodeURIComponent('Museo, Centro'));
  expect(html).toContain('42 min en total');
  expect(html).toContain('30 min de visita + 12 min en auto');
  expect(html).toContain('aria-label="12 min en auto hasta Museo"');
  const alta = vi.spyOn(api, 'agregarActividad').mockResolvedValue(item);
  try {
    await sumarEnOrden('viaje', fecha, visibles, 'Centro', false, new AbortController().signal, vi.fn());
    expect(alta.mock.calls.map(([, a]) => a.lugar)).toEqual(['Jardín, Norte', 'Museo, Centro']);
  } finally { alta.mockRestore(); }
});

it('distingue tiempo de visita, tramos y total sin contar los traslados como paradas', () => {
  const visibles = [30, 30, 30, 40].map((minutos, i) => ({ ...parada, minutos, nombre: 'Plaza ' + i }));
  const ver = (tiempos: (number | null)[]) => renderToStaticMarkup(
    <Paradas como="a_pie" tiempos={tiempos} tramos={[]} paradas={visibles} ciudad="Centro" quitar={vi.fn()} />);
  const html = ver([12, 20, 13]);
  expect(html).toContain('4 paradas · unas 3 h en total');
  expect(html).toContain('2 h 10 min de visita + 45 min a pie');
  expect(html.match(/<li>/g)).toHaveLength(4);
  expect(html.match(/class="visita-traslado"/g)).toHaveLength(3);
  expect(html.match(/<\/li><li role="presentation" class="visita-separador">/g)).toHaveLength(3);
  expect(html.match(/<span aria-hidden="true">↓<\/span>/g)).toHaveLength(3);
  expect(html).toContain('aria-label="12 min a pie hasta Plaza 1"');
  expect(html).toContain('aria-label="13 min a pie hasta Plaza 3"');
  const parcial = ver([12, null, 90]);
  expect(parcial).toContain('4 paradas · unas 2 h de visita');
  expect(parcial).not.toContain('No incluye los traslados.');
  expect(parcial).not.toContain('de visita +');
  expect(parcial).not.toContain('visita-nota');
  expect(parcial).not.toContain('hasta Plaza 2');
  expect(parcial).not.toContain('en total');
  expect(parcial).toContain('12 min a pie');
  expect(parcial).toContain('1 h 30 min a pie');
});
