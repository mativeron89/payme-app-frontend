import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Boton } from './Boton';
import CSS from './boton.css?raw';

/**
 * Los tres botones que Mati eligió el 25/12 mirando las opciones sobre la app
 * real: «Naranja» (principal), «B, con relieve» (cerrar, salir, borrar) y
 * «Relieve en todos.» (secundario). Estas medidas son las de esa elección: si
 * una cambia, cambia lo que él aprobó.
 *
 * Presionado, apagado, foco y ocupado NO están ratificados: acá sólo se fija
 * que existan, no cómo se ven.
 */

/** Las declaraciones de una regla, buscada por su selector exacto. */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en boton.css`);
  return Object.fromEntries(
    encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const corte = d.indexOf(':');
      return [d.slice(0, corte).trim(), d.slice(corte + 1).trim()];
    }),
  );
}

/** Canales 0–255 de `#rgb`, `#rrggbb` o `rgb(r, g, b)`. */
function canales(color: string): [number, number, number] {
  const corto = color.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (corto) return [corto[1]!, corto[2]!, corto[3]!].map((c) => parseInt(c + c, 16)) as [number, number, number];
  const largo = color.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (largo) return [largo[1]!, largo[2]!, largo[3]!].map((c) => parseInt(c, 16)) as [number, number, number];
  const decimal = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  if (decimal) return [Number(decimal[1]), Number(decimal[2]), Number(decimal[3])];
  throw new Error(`color sin medir: ${color}`);
}

/** Contraste WCAG 2.1 entre dos colores opacos. */
function contraste(a: string, b: string): number {
  const luminancia = (color: string) => {
    const [r, g, bl] = canales(color).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (clara + 0.05) / (oscura + 0.05);
}

const VARIANTES = ['principal', 'secundario', 'peligro'] as const;

describe('Boton · el marcado', () => {
  it.each(VARIANTES)('%s es un botón que no envía formularios, con su clase', (variante) => {
    const html = renderToStaticMarkup(<Boton variante={variante}>Finalizar</Boton>);
    expect(html).toBe(`<button type="button" class="pz-boton pz-boton--${variante}">Finalizar</button>`);
  });

  it('acepta lo que acepta un botón: enviar, apagado y un nombre accesible', () => {
    const html = renderToStaticMarkup(
      <Boton variante="principal" type="submit" disabled aria-label="Guardar el viaje">Guardar</Boton>,
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-label="Guardar el viaje"');
  });

  it('ocupado: avisa que trabaja y no admite un segundo toque', () => {
    const html = renderToStaticMarkup(<Boton variante="peligro" ocupado>Cerrar viaje</Boton>);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('>Cerrar viaje</button>');
  });

  it('sin ocupado no anuncia nada de más', () => {
    expect(renderToStaticMarkup(<Boton variante="secundario">Revisar tickets</Boton>)).not.toMatch(/aria-busy|disabled/);
  });
});

describe('Boton · las medidas que Mati eligió el 25/12', () => {
  it('los tres: esquina 18, letra 15 y 700, alto 51, labio de 3 y sombra', () => {
    const base = regla('.pz-boton');
    expect(base['border-radius']).toBe('18px');
    expect(base['font-size']).toBe('15px');
    expect(base['font-weight']).toBe('700');
    expect(base['min-height']).toBe('51px');
    expect(base['box-shadow']).toBe('0 3px 0 var(--pz-labio), 0 2px 6px rgba(16, 30, 59, 0.08)');
    expect(base.background).toBe('var(--pz-fondo)');
    expect(base.color).toBe('var(--pz-letra)');
    expect(base.border).toBe('1.5px solid var(--pz-borde)');
    expect(base['font-family']).toBe('var(--font-display)');
  });

  it('principal · «Naranja»: fondo naranja, letra blanca, labio #c9501f', () => {
    expect(regla('.pz-boton--principal')).toEqual({
      '--pz-fondo': 'rgb(240, 112, 60)', '--pz-letra': '#fff', '--pz-borde': 'rgb(240, 112, 60)', '--pz-labio': '#c9501f',
    });
  });

  it('secundario · «Relieve en todos.»: blanco, letra azul, borde y labio #cbd5e1', () => {
    expect(regla('.pz-boton--secundario')).toEqual({
      '--pz-fondo': '#fff', '--pz-letra': 'rgb(16, 30, 59)', '--pz-borde': '#cbd5e1', '--pz-labio': '#cbd5e1',
    });
  });

  it('peligro · «B, con relieve»: rosa, letra roja, labio #ecc3bb', () => {
    expect(regla('.pz-boton--peligro')).toEqual({
      '--pz-fondo': '#fbe7e4', '--pz-letra': '#b3452f', '--pz-borde': 'rgba(179, 69, 47, 0.22)', '--pz-labio': '#ecc3bb',
    });
  });

  it('ocupa todo el ancho y no trae candado ni otro dibujo propio', () => {
    expect(regla('.pz-boton').width).toBe('100%');
    expect(CSS).not.toMatch(/url\(|content:\s*['"][^'"]/);
  });

  it('el contraste de la letra está medido, también donde no llega a 4,5', () => {
    const medir = (variante: string) => {
      const r = regla(`.pz-boton--${variante}`);
      return Math.round(contraste(r['--pz-letra']!, r['--pz-fondo']!) * 100) / 100;
    };
    // Blanco sobre naranja queda debajo de AA para letra de 15 px. Es la
    // elección vigente (D236 y «Naranja»): se mide para que se vea, no se tapa.
    expect(medir('principal')).toBe(2.96);
    expect(medir('secundario')).toBeGreaterThanOrEqual(4.5);
    expect(medir('peligro')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Boton · los estados sin decidir existen', () => {
  it.each([
    ['presionado', /\.pz-boton:active:not\(:disabled\),\n\.pz-boton\[data-muestra='presionado'\] \{/],
    ['foco', /\.pz-boton:focus-visible,\n\.pz-boton\[data-muestra='foco'\] \{/],
    ['apagado', /\.pz-boton:disabled \{/],
    ['ocupado', /\.pz-boton\[aria-busy='true'\] \{/],
  ])('%s', (_, patron) => expect(CSS).toMatch(patron));

  it('el giro de ocupado se detiene si la persona pidió menos movimiento', () => {
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n  \.pz-boton\[aria-busy='true'\]::before \{\n    animation: none;/);
  });
});
