import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Desplegable } from './Desplegable';
import CSS from './desplegable.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * El desplegable de la app en sus dos formas: la tarjeta de las secciones de la
 * mesa (`.desplegable`, D469) y el título de mes del historial de Mesas
 * (`.mes-desplegable`, D1062). Un botón que dice si está abierto y controla su
 * cuerpo. Medidas tomadas de la app; la pieza va como propuesta.
 */

/** Las declaraciones de una regla, buscada por su selector exacto. */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector}`);
  return Object.fromEntries(
    encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const corte = d.indexOf(':');
      return [d.slice(0, corte).trim(), d.slice(corte + 1).trim()];
    }),
  );
}

const nada = () => undefined;

describe('Desplegable · la sección de la mesa', () => {
  const cerrado = renderToStaticMarkup(<Desplegable titulo="Tus consumos" abierto={false} alAlternar={nada}><p>platos</p></Desplegable>);
  const abierto = renderToStaticMarkup(<Desplegable titulo="Tus consumos" abierto alAlternar={nada}><p>platos</p></Desplegable>);
  it('es una región que se llama como su título', () => {
    const id = /<section class="pz-desplegable" aria-labelledby="([^"]+)">/.exec(cerrado)?.[1];
    expect(id).toBeTruthy();
    expect(cerrado).toContain(`<span id="${id}" class="pz-desplegable-titulo">Tus consumos</span>`);
  });
  it('el título es un botón que dice si está abierto y qué controla', () => {
    const cuerpo = /aria-controls="([^"]+)"/.exec(cerrado)?.[1];
    expect(cerrado).toMatch(/<button type="button" class="pz-desplegable-cabecera pz-desplegable-cabecera--sola" aria-expanded="false" aria-controls="[^"]+">/);
    expect(cerrado).toContain(`<div id="${cuerpo}" class="pz-desplegable-cuerpo" hidden="">`);
    expect(abierto).toContain('aria-expanded="true"');
    expect(abierto).not.toContain('hidden=""');
  });
  it('abierto, la flecha gira', () => {
    expect(abierto).toContain('pz-desplegable-flecha pz-desplegable-flecha--abierta');
    expect(cerrado).not.toContain('pz-desplegable-flecha--abierta');
    expect(regla('.pz-desplegable-flecha--abierta').transform).toBe('rotate(180deg)');
  });
  it('con resumen la cabecera es de dos renglones; vacío, guarda su lugar para que nada se mueva', () => {
    const con = renderToStaticMarkup(<Desplegable titulo="Tu parte" resumen="$277.50" abierto={false} alAlternar={nada}>x</Desplegable>);
    expect(con).toContain('<button type="button" class="pz-desplegable-cabecera" aria-expanded="false"');
    expect(con).toContain('<span class="pz-desplegable-resumen">$277.50</span>');
    const vacio = renderToStaticMarkup(<Desplegable titulo="Solicitudes" resumen="" abierto={false} alAlternar={nada}>x</Desplegable>);
    expect(vacio).toContain('<span class="pz-desplegable-resumen">\u00a0</span>');
  });
  it('la cabecera mide 56 px de alto mínimo, como en la app', () => {
    expect(regla('.pz-desplegable-cabecera')['min-height']).toBe('56px');
    expect(regla('.pz-desplegable-titulo')['font-size']).toBe('15.5px');
  });
});

describe('Desplegable · el mes del historial', () => {
  const html = renderToStaticMarkup(<Desplegable forma="mes" titulo="Diciembre 2026" abierto alAlternar={nada}><p>mesas</p></Desplegable>);
  it('es una región con el nombre del mes y su título es un encabezado con el botón adentro', () => {
    expect(html).toMatch(/^<section class="pz-desplegable-mes" aria-label="Diciembre 2026"><h2 class="pz-desplegable-mes-titulo"><button type="button" class="pz-desplegable-mes-boton" aria-expanded="true" aria-controls="[^"]+">Diciembre 2026</);
  });
  it('cerrado, esconde sus mesas', () => {
    const cerrado = renderToStaticMarkup(<Desplegable forma="mes" titulo="Noviembre 2026" abierto={false} alAlternar={nada}><p>mesas</p></Desplegable>);
    expect(cerrado).toMatch(/<div id="[^"]+" hidden=""><p>mesas<\/p><\/div>/);
  });
  it('el botón ocupa el renglón y se toca en 44 px', () => {
    expect(regla('.pz-desplegable-mes-boton')['min-height']).toBe('44px');
    expect(regla('.pz-desplegable-mes-boton').width).toBe('100%');
    expect(regla('.pz-desplegable-mes-titulo')['text-transform']).toBe('uppercase');
  });
});

describe('Desplegable · la pieza', () => {
  it('toda clase de la hoja empieza con pz-desplegable', () => {
    const clases = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
    expect(clases.filter((c) => !c.startsWith('pz-desplegable'))).toEqual([]);
  });
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
