import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Dias } from './Itinerario';
import { recorridosDelDia } from './recorrido';
import type { Actividad } from '../../api/viajesItinerario';

const base = 'https://www.google.com/maps/dir/?api=1';
const rutas = (...lugares: (string | null)[]) => recorridosDelDia(lugares.map(lugar => ({ lugar })));
const cinco = base + '&origin=A&destination=E&waypoints=B%7CC%7CD';
const paseo: Actividad = { fecha: '2026-10-05', hora: null, tipo: 'actividad', titulo: 'Paseo', lugar: null,
  notas: null, moneda: null, monto_cents: null, origen: 'excel', fila_origen: 2, link: null };

describe('Recorrido del día', () => {
  it('codifica tildes, espacios, signos y barras en los valores sin agregar parámetros', () => {
    expect(rutas('Café & sol | #1', 'A+B', 'Río')).toEqual([
      base + '&origin=Caf%C3%A9%20%26%20sol%20%20%20%231&destination=R%C3%ADo&waypoints=A%2BB',
    ]);
  });
  it('respeta el orden, incluso al volver a un lugar anterior', () => {
    expect(rutas('A', 'B', 'C', 'A')).toEqual([base + '&origin=A&destination=A&waypoints=B%7CC']);
  });
  it('omite lugares ausentes y junta únicamente los repetidos consecutivos', () => {
    expect(rutas(null, ' A ', '', 'A', 'A', null, '   ', 'B', null)).toEqual([base + '&origin=A&destination=B']);
    expect(rutas(null, 'A', 'A')).toEqual([base + '&destination=A']);
    expect(rutas(null, '  ')).toEqual([]);
  });
  it('cinco lugares caben y seis necesitan otro tramo', () => {
    expect(rutas(...'ABCDE')).toEqual([cinco]);
    expect(rutas(...'ABCDEF')).toEqual([cinco, base + '&origin=E&destination=F']);
  });
  it('no ofrece el enlace sin lugares ni durante la vista previa', () => {
    expect(renderToStaticMarkup(<Dias items={[paseo]} lectura />)).not.toContain('<a ');
    expect(renderToStaticMarkup(<Dias items={[{ ...paseo, lugar: 'A' }]} />)).not.toContain('<a ');
  });
  it('conserva el extremo común en cada tramo sucesivo', () => {
    expect(rutas(...'ABCDEFG')).toEqual([cinco, base + '&origin=E&destination=G&waypoints=F']);
    expect(rutas(...'ABCDEFGHIJ')).toEqual([cinco, base + '&origin=E&destination=I&waypoints=F%7CG%7CH', base + '&origin=I&destination=J']);
  });
  it('nueve lugares usan dos enlaces con tres intermedias cada uno', () => {
    expect(rutas(...'ABCDEFGHI')).toEqual([cinco, base + '&origin=E&destination=I&waypoints=F%7CG%7CH']);
  });
  it('mide el href codificado y acorta el tramo al superar 2048', () => {
    const largo = 'á'.repeat(250);
    const corto = 'é'.repeat(50);
    expect(encodeURIComponent(largo)).toHaveLength(1500);
    const enlaces = rutas(corto, largo, corto, 'D');
    expect(enlaces).toEqual([
      base + '&origin=' + encodeURIComponent(corto) + '&destination=' + encodeURIComponent(largo),
      base + '&origin=' + encodeURIComponent(largo) + '&destination=D&waypoints=' + encodeURIComponent(corto),
    ]);
    for (const enlace of enlaces) expect(enlace.length).toBeLessThanOrEqual(2048);
    const limite = 'x'.repeat(2048 - (base + '&origin=A&destination=B&waypoints=').length);
    expect(rutas('A', limite, 'B')).toHaveLength(1);
    expect(rutas('A', limite + 'x', 'B')).toHaveLength(2);
  });
  it('preserva dos destinos que no caben juntos sin exceder el límite ni repetir el anterior', () => {
    const uno = '海'.repeat(120);
    const dos = '山'.repeat(120);
    expect(rutas(uno, dos)).toEqual([base + '&destination=' + encodeURIComponent(uno), base + '&destination=' + encodeURIComponent(dos)]);
    expect(rutas('A', uno, dos, 'B')).toEqual([base + '&origin=A&destination=' + encodeURIComponent(uno), base + '&origin=' + encodeURIComponent(dos) + '&destination=B']);
  });
});

it('reserva el separador para paradas distintas en origen, destino e intermedias', () => {
  expect(rutas('Inicio', 'Bar | Grill', 'Fin')).toEqual([
    base + '&origin=Inicio&destination=Fin&waypoints=Bar%20%20%20Grill',
  ]);
  for (const signo of ['|', '||', '|&|', '#|%', '海|🍽️']) {
    const lugares = ['A', 'B', 'C', 'D', 'E', 'F'].map(x => x + signo + x);
    const [primero, segundo] = rutas(...lugares).map(url => new URL(url).searchParams);
    const paradas = [primero!.get('origin'), ...primero!.get('waypoints')!.split('|'), primero!.get('destination'), segundo!.get('destination')];
    expect(paradas).toEqual(lugares.map(x => x.replaceAll('|', ' ')));
    expect(segundo!.get('origin')).toBe(primero!.get('destination'));
  }
});

it('un sustituto aislado no impide codificar el recorrido', () => {
  expect(rutas('A\ud800B')).toEqual([base + '&destination=A%EF%BF%BDB']);
});
