import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hoja, LaminaDeHoja } from './Hoja';
import CSS from './hoja.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * La hoja se arma con el sistema de hojas de la app (`.sheet-overlay`, `.sheet`,
 * la manija y `useHojaModal`, que trae el foco, Escape, «atrás» y deslizar para
 * cerrar, D1052 y D1053). Lo propio de la pieza es el orden de adentro: título,
 * texto, contenido y acciones. Propuesta, sin ratificar.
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

describe('LaminaDeHoja · lo que se ve de la hoja', () => {
  const decision = renderToStaticMarkup(
    <LaminaDeHoja titulo="¿Guardar los cambios?" texto="Puedes seguir editando." alCerrar={nada}
      acciones={<button type="button">Guardar</button>} />,
  );

  it('es un diálogo modal que se llama como su título', () => {
    const id = decision.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(decision).toMatch(/^<div class="sheet pz-hoja" role="dialog" aria-modal="true"/);
    expect(id).toBeTruthy();
    expect(decision).toContain(`<h2 id="${id}" class="pz-hoja-titulo" data-cabecera-hoja="true">¿Guardar los cambios?</h2>`);
  });

  it('lleva la manija de la app, que es de donde se arrastra', () => {
    expect(decision).toContain('class="sheet-manija"');
    expect(decision).toContain('data-manija');
  });

  it('el texto y las acciones van en su lugar, y sin cruz no hay botón de cerrar', () => {
    expect(decision).toContain('<p class="pz-hoja-texto">Puedes seguir editando.</p>');
    expect(decision).toContain('<div class="pz-hoja-acciones"><button type="button">Guardar</button></div>');
    expect(decision).not.toContain('pz-hoja-cruz');
  });

  it('con cruz, cerrar es un botón con nombre', () => {
    const formulario = renderToStaticMarkup(
      <LaminaDeHoja titulo="Agregar gasto" nombreDeLaCruz="Cerrar" alCerrar={nada}><input aria-label="Monto" /></LaminaDeHoja>,
    );
    expect(formulario).toContain('<button type="button" class="pz-hoja-cruz" aria-label="Cerrar">');
    // El nombre de la cruz llega de afuera: la pieza no trae textos propios.
    expect(renderToStaticMarkup(<LaminaDeHoja titulo="Add expense" nombreDeLaCruz="Close" alCerrar={nada} />))
      .toContain('<button type="button" class="pz-hoja-cruz" aria-label="Close">');
    expect(formulario).toContain('<div class="pz-hoja-cuerpo"><input aria-label="Monto"/></div>');
  });
});

describe('Hoja', () => {
  it('cerrada no dibuja nada, con o sin «atrás»', () => {
    expect(renderToStaticMarkup(<Hoja abierta={false} titulo="¿Guardar?" alCerrar={nada} />)).toBe('');
    expect(renderToStaticMarkup(<Hoja abierta={false} cierraConAtras={false} titulo="¿Guardar?" alCerrar={nada} />)).toBe('');
  });
});

describe('Hoja · las medidas', () => {
  it('el título y el texto son los de la hoja de decisión de la app', () => {
    expect(regla('.pz-hoja-titulo')).toMatchObject({ 'font-size': '24px', 'font-weight': '700' });
    expect(regla('.pz-hoja-texto')).toMatchObject({ 'font-size': 'var(--fs-body)', color: 'var(--text)' });
  });

  it('la cruz se toca en 44 por 44 y el foco se ve', () => {
    expect(regla('.pz-hoja-cruz')).toMatchObject({ width: 'var(--tap-min)', height: 'var(--tap-min)' });
    expect(regla('.pz-hoja-cruz:focus-visible').outline).toBe('2px solid var(--action)');
  });

  it('las acciones se apilan con aire para el relieve de los botones', () => {
    expect(regla('.pz-hoja-acciones')).toMatchObject({ display: 'flex', 'flex-direction': 'column', gap: 'var(--sp-3)' });
  });
});

describe('Hoja · las variables', () => {
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
