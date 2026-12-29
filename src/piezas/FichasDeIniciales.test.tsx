import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { colorDePersona } from './Avatar';
import { FichasDeIniciales } from './FichasDeIniciales';
import FUENTE from './FichasDeIniciales.tsx?raw';
import CSS from './fichas-de-iniciales.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * Las fichas de iniciales de la mesa (las `.qc-ficha` de la app, inventario 12
 * n.º 9): debajo de un plato son sólo dibujo (D628, D639); en la lista de la
 * mesa cada una dice su estado (D1037, D1038) y la de quien mira dice «Tú»
 * (D1056). Nunca un nombre completo ni un monto. Los textos llegan por props.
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

describe('FichasDeIniciales · debajo de un plato', () => {
  const html = renderToStaticMarkup(
    <FichasDeIniciales personas={[{ iniciales: 'Tú', orden: 0, tu: true }, { iniciales: 'LP', orden: 1 }]} resto={3} />,
  );
  it('son sólo dibujo: el texto de al lado es lo que se lee', () => {
    expect(html).toMatch(/^<span class="pz-fichas" aria-hidden="true">/);
    expect(html).not.toContain('role="img"');
  });
  it('cada persona lleva el color de su orden de llegada; la de quien mira va con borde y sin relleno', () => {
    expect(html).toContain('<span class="pz-ficha pz-ficha--tu">Tú</span>');
    expect(html).toContain(`<span class="pz-ficha" style="background:${colorDePersona(1)}">LP</span>`);
  });
  it('«+N» resume a quienes no entran', () => {
    expect(html).toContain('<span class="pz-ficha pz-ficha--mas">+3</span>');
  });
  it('sin nadie no dibuja nada', () => {
    expect(renderToStaticMarkup(<FichasDeIniciales personas={[]} />)).toBe('');
  });
});

describe('FichasDeIniciales · en la lista de la mesa', () => {
  const html = renderToStaticMarkup(
    <FichasDeIniciales faltan={2} resto={4} nombreDelResto="y 4 más" personas={[
      { iniciales: 'Tú', orden: 0, tu: true, estado: 'Ya elegiste', nombre: 'Tú, Ya elegiste' },
      { iniciales: 'LP', orden: 1, estado: 'Falta elegir', nombre: 'LP, Falta elegir' },
    ]} />,
  );
  it('con estados la lista se lee: cada persona es una imagen con su nombre y su estado', () => {
    expect(html).toMatch(/^<span class="pz-fichas pz-fichas--mesa">/);
    expect(html).toContain('<span class="pz-fichas-persona" role="img" aria-label="Tú, Ya elegiste"><span class="pz-ficha pz-ficha--tu">Tú</span><span>Ya elegiste</span></span>');
    expect(html).toContain('role="img" aria-label="LP, Falta elegir"');
  });
  it('los lugares sin ocupar van con «?» y no se leen', () => {
    expect(html.match(/<span class="pz-ficha pz-ficha--falta" aria-hidden="true">\?<\/span>/g)).toHaveLength(2);
  });
  it('«+N» se lee con el nombre que recibe', () => {
    expect(html).toContain('<span class="pz-ficha pz-ficha--mas" role="img" aria-label="y 4 más">+4</span>');
  });
});

describe('FichasDeIniciales · las medidas de la app', () => {
  it('la ficha mide 20 px, con letra de 10 y borde del color de la superficie', () => {
    const r = regla('.pz-ficha');
    expect(r.height).toBe('20px');
    expect(r['min-width']).toBe('20px');
    expect(r['font-size']).toBe('10px');
    expect(r.border).toBe('1.5px solid var(--surface)');
  });
  it('debajo de un plato se pisan 4 px; en la mesa van separadas y pasan de renglón', () => {
    expect(regla('.pz-ficha + .pz-ficha')['margin-left']).toBe('-4px');
    expect(regla('.pz-fichas--mesa')['flex-wrap']).toBe('wrap');
    expect(regla('.pz-fichas--mesa').gap).toBe('var(--sp-2)');
  });
  it('la de quien mira: borde y letra del color de acción, sin relleno', () => {
    expect(regla('.pz-ficha--tu')).toMatchObject({ 'border-color': 'var(--action)', background: 'var(--surface)', color: 'var(--action)' });
  });
});

describe('FichasDeIniciales · la pieza', () => {
  it('no trae textos propios: «Tú» y los estados llegan por props', () => {
    const codigo = FUENTE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(codigo).not.toMatch(/Tú|eligi|elegir|más/);
  });
  it('toda clase de la hoja empieza con pz-ficha', () => {
    const clases = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
    expect(clases.filter((c) => !c.startsWith('pz-ficha'))).toEqual([]);
  });
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
