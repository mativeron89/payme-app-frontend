import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Casilla, EnlaceDeCasilla } from './Casilla';
import CSS from './casilla.css?raw';

/**
 * Casilla (Checkbox). Sale de la casilla cuadrada llena de Notas (inventario
 * 11.3, D290): 22 px, esquina 7, borde de 2 px y, marcada, turquesa oscuro con
 * la tilde blanca. Todo es propuesta: nada de esto está aprobado.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en casilla.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

describe('Casilla · el marcado', () => {
  it('es una casilla de verdad dentro de su etiqueta, con la caja dibujada aparte', () => {
    const html = renderToStaticMarkup(<Casilla>Hielo</Casilla>);
    expect(html).toMatch(/^<div class="pz-casilla"><label class="pz-casilla__fila"><input type="checkbox" class="pz-casilla__control"\/>/);
    expect(html).toContain('<span class="pz-casilla__caja" aria-hidden="true">');
    expect(html).toContain('<span class="pz-casilla__texto">Hielo</span></label></div>');
  });

  it('acepta lo que acepta una casilla: marcada, apagada, nombre y valor', () => {
    const html = renderToStaticMarkup(<Casilla defaultChecked disabled name="lista" value="hielo">Hielo</Casilla>);
    expect(html).toContain('checked=""');
    expect(html).toContain('disabled=""');
    expect(html).toContain('name="lista"');
    expect(html).toContain('value="hielo"');
  });

  it('con error: lo anuncia y une la casilla con su mensaje', () => {
    const html = renderToStaticMarkup(<Casilla error="Marca la casilla para seguir.">Acepto los términos</Casilla>);
    expect(html).toContain('<div class="pz-casilla pz-casilla--error">');
    expect(html).toContain('aria-invalid="true"');
    const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<p class="pz-casilla__error" id="${id}">Marca la casilla para seguir.</p>`);
  });

  it('sin error no anuncia nada de más', () => {
    expect(renderToStaticMarkup(<Casilla>Hielo</Casilla>)).not.toMatch(/aria-invalid|aria-describedby|pz-casilla__error/);
  });

  it('el texto puede traer un enlace, que sigue siendo un enlace', () => {
    const html = renderToStaticMarkup(<Casilla>Acepto los <EnlaceDeCasilla href="#terminos">Términos de Uso</EnlaceDeCasilla>.</Casilla>);
    expect(html).toContain('<span class="pz-casilla__texto">Acepto los <a class="pz-casilla__enlace" href="#terminos">Términos de Uso</a>.</span>');
  });

  it('el enlace se ve como los de la app: turquesa oscuro y subrayado', () => {
    expect(regla('.pz-casilla__enlace')).toEqual({ color: 'var(--link)', 'text-decoration': 'underline' });
  });
});

describe('Casilla · las medidas del formato 11.3', () => {
  it('la caja: 22 px, esquina 7, borde de 2 px gris', () => {
    const caja = regla('.pz-casilla__caja');
    expect(caja.width).toBe('22px');
    expect(caja.height).toBe('22px');
    expect(caja['border-radius']).toBe('7px');
    expect(caja.border).toBe('2px solid var(--text-muted)');
    expect(caja.background).toBe('var(--surface)');
  });

  it('marcada: llena de turquesa oscuro, con la tilde blanca', () => {
    expect(regla('.pz-casilla__control:checked + .pz-casilla__caja')).toEqual({
      'border-color': 'var(--teal-txt)', background: 'var(--teal-txt)', color: 'var(--on-dark)',
    });
  });

  it('la fila mide 44 px de alto para el dedo y la casilla real ocupa toda la caja', () => {
    expect(regla('.pz-casilla__fila')['min-height']).toBe('var(--tap-min)');
    expect(regla('.pz-casilla__control').opacity).toBe('0');
  });

  it('existen el foco del teclado, el apagado y el error', () => {
    expect(CSS).toMatch(/\.pz-casilla__control:focus-visible \+ \.pz-casilla__caja \{\n  outline: 2px solid var\(--action\);/);
    expect(CSS).toMatch(/\.pz-casilla__control:disabled ~ \.pz-casilla__texto \{/);
    expect(regla('.pz-casilla--error .pz-casilla__caja')['border-color']).toBe('var(--warning)');
  });
});
