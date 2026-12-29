import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Chip, Contador, Etiqueta } from './Etiqueta';
import CSS from './etiqueta.css?raw';

/**
 * Etiqueta (Badge / Chip). Las de estado salen de los cartelitos de Viajes
 * (inventario 12.8, 12.5, 12.3 y 12.2); el contador, del número rojo de la
 * campana (12.10, D230 y D240).
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en etiqueta.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
function elementos(nodo: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(nodo)) return nodo.flatMap(elementos);
  if (!isValidElement<Record<string, unknown>>(nodo)) return [];
  return [nodo, ...elementos(nodo.props.children as ReactNode)];
}

describe('Etiqueta · de estado', () => {
  it.each(['neutra', 'exito', 'aviso', 'error', 'informacion'] as const)('%s lleva su clase y su texto', (tono) => {
    expect(renderToStaticMarkup(<Etiqueta tono={tono}>Pendiente</Etiqueta>))
      .toBe(`<span class="pz-etiqueta pz-etiqueta--${tono}">Pendiente</span>`);
  });

  it('sin tono es neutra, y puede llevar un dibujo antes del texto', () => {
    expect(renderToStaticMarkup(<Etiqueta icono={<i>✓</i>}>Pagado</Etiqueta>))
      .toBe('<span class="pz-etiqueta pz-etiqueta--neutra"><span class="pz-etiqueta__icono" aria-hidden="true"><i>✓</i></span>Pagado</span>');
  });

  it('medidas del 12.8: píldora, 3 × 10 de aire, letra de 13 en negrita', () => {
    const base = regla('.pz-etiqueta');
    expect(base.padding).toBe('3px 10px');
    expect(base['border-radius']).toBe('var(--r-full)');
    expect(base['font-size']).toBe('13px');
    expect(base['font-weight']).toBe('700');
    expect(base['font-family']).toBe('var(--font-body)');
  });

  it.each([
    ['neutra', 'var(--surface-2)', 'var(--text-muted)'],
    ['exito', 'var(--success-tint)', 'var(--success)'],
    ['aviso', 'var(--warning-tint)', 'var(--warning)'],
    ['error', 'var(--danger-tint)', 'var(--danger)'],
    ['informacion', 'var(--info-tint)', 'var(--info)'],
  ])('%s: fondo y letra de la paleta de estados', (tono, fondo, letra) => {
    expect(regla(`.pz-etiqueta--${tono}`)).toEqual({ background: fondo, color: letra });
  });
});

describe('Etiqueta · contador', () => {
  it('muestra el número y se lee con su nombre completo', () => {
    expect(renderToStaticMarkup(<Contador cantidad={5} nombre="5 sin leer" />))
      .toBe('<span class="pz-contador" role="img" aria-label="5 sin leer">5</span>');
  });

  it('más de 9 se escribe «9+», como en la campana', () => {
    expect(renderToStaticMarkup(<Contador cantidad={12} nombre="12 sin leer" />)).toContain('>9+</span>');
  });

  it('en cero no se dibuja', () => {
    expect(renderToStaticMarkup(<Contador cantidad={0} nombre="0 sin leer" />)).toBe('');
  });

  it('medidas del 12.10: 18 px de alto, rojo con número blanco de 11', () => {
    const c = regla('.pz-contador');
    expect(c.height).toBe('18px');
    expect(c['min-width']).toBe('18px');
    expect(c.background).toBe('var(--danger)');
    expect(c.color).toBe('var(--white)');
    expect(c['font-size']).toBe('11px');
    // El aro que lo separa de la campana es del color del encabezado, como `.hdr-badge`.
    expect(c['box-shadow']).toBe('0 0 0 2px var(--action)');
  });
});

describe('Etiqueta · chip que se quita', () => {
  it('el texto y un botón con nombre propio para quitarlo', () => {
    const html = renderToStaticMarkup(<Chip nombreDeQuitar="Quitar a Luis" alQuitar={() => undefined}>Luis</Chip>);
    expect(html).toMatch(/^<span class="pz-chip"><span class="pz-chip__texto">Luis<\/span><button type="button" class="pz-chip__quitar" aria-label="Quitar a Luis">/);
  });

  it('avisa cuando se toca la cruz', () => {
    let veces = 0;
    const boton = elementos(Chip({ nombreDeQuitar: 'Quitar a Luis', alQuitar: () => { veces += 1; }, children: 'Luis' }))
      .find((e) => e.type === 'button')!;
    (boton.props.onClick as () => void)();
    expect(veces).toBe(1);
  });

  it('la cruz ofrece 44 px al dedo aunque se vea chica', () => {
    const area = regla('.pz-chip__quitar::after');
    expect(area.width).toBe('var(--tap-min)');
    expect(area.height).toBe('var(--tap-min)');
    expect(CSS).toMatch(/\.pz-chip__quitar:focus-visible \{\n  outline: 2px solid var\(--action\);/);
    // El anillo queda dentro del botón: por fuera pisaba el texto del chip.
    expect(regla('.pz-chip__quitar:focus-visible')['outline-offset']).toBe('-2px');
    expect(regla('.pz-chip').gap).toBe('6px');
    // Con el texto cortado a una línea, un interlineado de 1 le comía la «g» y la «p».
    expect(regla('.pz-chip__texto')['line-height']).toBe('1.3');
  });
});

describe('Etiqueta · de atraso (inventario 12.4, D1240)', () => {
  it('lleva su clase y su texto', () => {
    expect(renderToStaticMarkup(<Etiqueta tono="atraso">+25 min</Etiqueta>)).toBe('<span class="pz-etiqueta pz-etiqueta--atraso">+25 min</span>');
  });

  it('medidas del «+25 min» del plan de hoy: amarillo muy pálido con letra azul, 3 × 9 de aire y esquina de 16', () => {
    expect(regla('.pz-etiqueta--atraso')).toEqual({
      padding: '3px 9px', 'border-radius': '16px', background: 'var(--warning-tint)', color: 'var(--text)',
      'font-family': 'var(--font-display)', 'font-size': 'var(--fs-sm)', 'font-variant-numeric': 'tabular-nums',
    });
  });
});
