import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Interruptor } from './Interruptor';
import CSS from './interruptor.css?raw';

/**
 * Interruptor (Switch). Sale del de «Mostrar en Inicio» (inventario 11.7,
 * D1230): riel de 48 × 28 dentro de un área de 48 × 44, perilla blanca de
 * 22 px; apagado gris, encendido azul.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en interruptor.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

describe('Interruptor · el marcado', () => {
  it('es un interruptor de verdad, nombrado por su etiqueta', () => {
    const html = renderToStaticMarkup(<Interruptor etiqueta="Mostrar en Inicio" />);
    expect(html).toBe(
      '<label class="pz-interruptor"><span class="pz-interruptor__texto"><span class="pz-interruptor__etiqueta">Mostrar en Inicio</span></span>'
      + '<input type="checkbox" role="switch" class="pz-interruptor__control"/></label>',
    );
  });

  it('encendido y apagado pasan a la casilla real', () => {
    const html = renderToStaticMarkup(<Interruptor etiqueta="Mostrar en Inicio" defaultChecked disabled />);
    expect(html).toContain('checked=""');
    expect(html).toContain('disabled=""');
  });

  it('la descripción se lee junto con el interruptor', () => {
    const html = renderToStaticMarkup(<Interruptor etiqueta="Te invitan a una mesa" descripcion="Te llega un correo." />);
    const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<span class="pz-interruptor__descripcion" id="${id}">Te llega un correo.</span>`);
  });
});

describe('Interruptor · las medidas del formato 11.7', () => {
  it('área de 48 × 44 y riel de 28 px de alto, gris cuando está apagado', () => {
    const control = regla('.pz-interruptor__control');
    expect(control.width).toBe('48px');
    expect(control.height).toBe('var(--tap-min)');
    const riel = regla('.pz-interruptor__control::before');
    expect(riel.inset).toBe('8px 0');
    expect(riel['border-radius']).toBe('14px');
    expect(riel.background).toBe('var(--text-muted)');
  });

  it('perilla blanca de 22 px que corre 20 px; encendido, riel azul', () => {
    const perilla = regla('.pz-interruptor__control::after');
    expect(perilla.width).toBe('22px');
    expect(perilla.height).toBe('22px');
    expect(perilla.background).toBe('#fff');
    expect(regla('.pz-interruptor__control:checked::before').background).toBe('var(--action)');
    expect(regla('.pz-interruptor__control:checked::after').transform).toBe('translateX(20px)');
  });

  it('la fila mide 48 px, y existen el foco, el apagado y menos movimiento', () => {
    expect(regla('.pz-interruptor')['min-height']).toBe('48px');
    expect(CSS).toMatch(/\.pz-interruptor__control:focus-visible \{\n  outline: 2px solid var\(--action\);/);
    expect(regla('.pz-interruptor__control:disabled').opacity).toBe('0.6');
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n  \.pz-interruptor__control::after \{\n    transition: none;/);
  });
});
