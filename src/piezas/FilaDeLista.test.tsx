import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FilaDeLista } from './FilaDeLista';
import CSS from './fila-de-lista.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * La fila sale de `.list-row` (inventario 9 n.º 1, el formato más usado). El
 * interruptor es la pieza `Interruptor` de la librería. Propuesta, sin ratificar.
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

describe('FilaDeLista · qué es según lo que hace', () => {
  it('sin acción es una fila quieta', () => {
    const html = renderToStaticMarkup(<FilaDeLista titulo="Correo" detalle="Cuenta de ejemplo" />);
    expect(html.startsWith('<div class="pz-fila">')).toBe(true);
    expect(html).toContain('<span class="pz-fila-titulo">Correo</span>');
    expect(html).toContain('<span class="pz-fila-detalle">Cuenta de ejemplo</span>');
  });

  it('con acción es un botón, y la flecha es un adorno', () => {
    const html = renderToStaticMarkup(<FilaDeLista titulo="Bloqueados" flecha onClick={nada} />);
    expect(html.startsWith('<button type="button" class="pz-fila pz-fila--boton">')).toBe(true);
    expect(html).toContain('class="pz-fila-flecha"');
    expect(html).toContain('aria-hidden="true"');
  });

  it('con interruptor lleva el Interruptor de la librería, y su etiqueta ocupa la fila', () => {
    const html = renderToStaticMarkup(
      <FilaDeLista titulo="Mostrar en Inicio" detalle="Sólo para ti" icono="home" interruptor={{ activo: true, alCambiar: nada }} />,
    );
    expect(html.startsWith('<div class="pz-fila pz-fila--interruptor"><span class="pz-fila-icono">')).toBe(true);
    // El título y el detalle son la etiqueta del interruptor: tocarlos lo enciende o lo apaga.
    expect(html).toContain('<div class="pz-fila-ocupa"><label class="pz-interruptor">');
    expect(html).toContain('<span class="pz-interruptor__etiqueta">Mostrar en Inicio</span>');
    expect(html).toMatch(/<span class="pz-interruptor__descripcion" id="[^"]+">Sólo para ti<\/span>/);
    expect(html).toMatch(/<input[^>]*type="checkbox"[^>]*role="switch"[^>]*class="pz-interruptor__control"[^>]*checked=""/);
    // Uno solo, y sin dibujo propio de la fila.
    expect(html.match(/role="switch"/g)).toHaveLength(1);
    expect(html).not.toContain('pz-fila-titulo');
    const apagado = renderToStaticMarkup(
      <FilaDeLista titulo="Mostrar en Inicio" interruptor={{ activo: false, alCambiar: nada }} />,
    );
    expect(apagado).not.toContain('checked');
  });

  it('el ícono va a la izquierda y el importe a la derecha, en ese orden', () => {
    const html = renderToStaticMarkup(<FilaDeLista titulo="Taquería" icono="receipt" importe="$210" />);
    const orden = ['pz-fila-icono', 'pz-fila-titulo', 'pz-fila-importe'].map((c) => html.indexOf(c));
    expect(orden.every((p) => p >= 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
  });
});

describe('FilaDeLista · las medidas', () => {
  it('la fila mide lo que mide la de la app y se toca cómoda', () => {
    expect(regla('.pz-fila')).toMatchObject({ 'min-height': '60px', padding: 'var(--sp-3) var(--sp-4)', gap: 'var(--sp-3)' });
  });

  it('el importe usa cifras parejas', () => {
    expect(regla('.pz-fila-importe')['font-variant-numeric']).toBe('tabular-nums');
  });

  it('con interruptor la fila sigue midiendo 60: los 48 del interruptor más 6 arriba y abajo', () => {
    expect(regla('.pz-fila--interruptor')['padding-block']).toBe('6px');
    expect(regla('.pz-fila-ocupa')).toMatchObject({ flex: '1', 'min-width': '0' });
    // La fila no dibuja un interruptor propio: es el de la librería.
    expect(CSS).not.toMatch(/pz-fila-interruptor|appearance|:checked/);
  });

  it('el foco se ve en la fila que es botón', () => {
    expect(regla('.pz-fila--boton:focus-visible').outline).toBe('2px solid var(--action)');
  });
});

describe('FilaDeLista · las variables', () => {
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
