import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PORCENTAJES_DE_PROPINA, PROPINA_INICIAL, SelectorDePropina } from './SelectorDePropina';
import CSS from './selector-de-propina.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * El selector de «Propina de la mesa» de la app: 0, 5, 10, 15 y 20 % y «Monto
 * en pesos» (D905), con el 10 % marcado de entrada (D1015). El 0 % es una opción
 * como las demás: elegir es obligatorio, dejar propina no.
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
// Los textos de la app, que la pieza recibe: no trae ninguno propio.
const TEXTOS = { titulo: 'Propina de la mesa', monto: 'Monto en pesos', nombreDelMonto: 'Monto de la propina de la mesa' };
const selector = (valor: number | 'monto' | null, monto = '') => renderToStaticMarkup(
  <SelectorDePropina valor={valor} alCambiar={nada} monto={monto} alCambiarMonto={nada} textos={TEXTOS} />,
);
const apretados = (html: string) => [...html.matchAll(/aria-pressed="true"[^>]*>([^<]+)</g)].map((m) => m[1]);

describe('SelectorDePropina · las opciones', () => {
  it('son 0, 5, 10, 15 y 20 %, y arranca en 10 %', () => {
    expect(PORCENTAJES_DE_PROPINA).toEqual([0, 5, 10, 15, 20]);
    expect(PROPINA_INICIAL).toBe(10);
  });

  it('dibuja las cinco y «Monto en pesos», en ese orden, dentro de un grupo con nombre', () => {
    const html = selector(PROPINA_INICIAL);
    const id = html.match(/role="group" aria-labelledby="([^"]+)"/)?.[1];
    expect(html).toContain(`id="${id}">Propina de la mesa<`);
    expect([...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]))
      .toEqual(['0%', '5%', '10%', '15%', '20%', 'Monto en pesos']);
    expect(apretados(html)).toEqual(['10%']);
  });

  it('el 0 % se elige como cualquier otra', () => {
    const html = selector(0);
    expect(apretados(html)).toEqual(['0%']);
    expect(html).toContain('<button type="button" class="pz-propina-opcion pz-propina-opcion--elegida" aria-pressed="true">0%</button>');
  });

  it('sin elegir no marca ninguna', () => {
    expect(apretados(selector(null))).toEqual([]);
  });

  it('«Monto en pesos» abre un campo con nombre y teclado de números', () => {
    expect(selector(10)).not.toContain('<input');
    const html = selector('monto', '150.50');
    expect(apretados(html)).toEqual(['Monto en pesos']);
    // Es el Campo de la librería, de importe: el «$» delante y la etiqueta sólo para el lector de pantalla.
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(html).toMatch(/<label class="pz-campo__etiqueta pz-campo__etiqueta--oculta" for="[^"]+">Monto de la propina de la mesa<\/label>/);
    expect(html).toContain('<span class="pz-campo__prefijo" aria-hidden="true">$</span>');
    expect(html).toMatch(/<input type="text" class="pz-campo__control"[^>]*inputMode="decimal"[^>]*placeholder="0\.00"[^>]*value="150\.50"\/>/);
    expect(CSS).not.toMatch(/pz-propina-campo/);
  });
});

describe('SelectorDePropina · los textos', () => {
  it('todo texto llega de afuera: en otro idioma no queda ninguno en español', () => {
    const html = renderToStaticMarkup(
      <SelectorDePropina valor="monto" alCambiar={nada} monto="20" alCambiarMonto={nada}
        textos={{ titulo: 'Table tip', monto: 'Amount in pesos', nombreDelMonto: 'Table tip amount' }} />,
    );
    expect(html).toMatch(/<div class="pz-propina-titulo" id="[^"]+">Table tip<\/div>/);
    expect(apretados(html)).toEqual(['Amount in pesos']);
    expect(html).toMatch(/for="[^"]+">Table tip amount<\/label>/);
    expect(html).not.toMatch(/Propina|Monto/);
  });
});

describe('SelectorDePropina · las medidas de la app', () => {
  it('cada opción se toca en 44 px y las cinco entran en una fila', () => {
    expect(regla('.pz-propina-opciones')).toMatchObject({ display: 'grid', 'grid-template-columns': 'repeat(5, minmax(0, 1fr))' });
    expect(regla('.pz-propina-opcion')['min-height']).toBe('var(--tap-min)');
    expect(regla('.pz-propina-opcion--monto')['grid-column']).toBe('1 / -1');
  });

  it('la elegida va en naranja con letra azul, y el foco se ve', () => {
    expect(regla('.pz-propina-opcion--elegida')).toMatchObject({
      background: 'var(--brand)', 'border-color': 'var(--brand-ink)', color: 'var(--text)',
    });
    expect(regla('.pz-propina-opcion:focus-visible').outline).toBe('2px solid var(--action)');
  });
});

describe('SelectorDePropina · las variables', () => {
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
