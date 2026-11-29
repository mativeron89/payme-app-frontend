import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * C318 · D1018 (recomendaciones 2, 6, 8 y 14) · la hoja de estilos de la tanda
 * «Mi parte»: textos de la propina a 16 px o más, objetivos de 44 px, cambio de
 * pastilla de 180 ms que se apaga con movimiento reducido, y el QR más grande
 * sólo en la hoja del engranaje. Se vigila el valor que ejecuta (la última
 * declaración de la regla, sin comentarios).
 */
const CSS = readFileSync(new URL('../../styles/ux-miparte.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

function cuerpo(selector: string, dentroDe = CSS): string {
  const escapado = selector.replace(/[.\\~+>()[\]="-]/g, '\\$&');
  const m = dentroDe.match(new RegExp(`(?:^|[\\n}])\\s*${escapado}\\s*{([^}]*)}`));
  if (!m) throw new Error(`falta la regla ${selector}`);
  return m[1]!;
}

function valor(regla: string, propiedad: string): string | null {
  const vs = [...regla.matchAll(new RegExp(`(?:^|[;{\\s])${propiedad}:\\s*([^;]+);`, 'g'))].map((m) => m[1]!.trim());
  return vs.at(-1) ?? null;
}

function px(v: string | null): number {
  if (v === 'var(--fs-body)') return 16;
  if (v === 'var(--tap-min)') return 44;
  const m = v?.match(/^(\d+(?:\.\d+)?)px$/);
  if (!m) throw new Error(`no es un valor en px: ${v}`);
  return Number(m[1]);
}

describe('C318 · la propina de la mesa', () => {
  it('🔴 las pastillas, el título y los avisos a 16 px o más', () => {
    for (const sel of ['.propina-mesa-pill', '.propina-mesa-titulo', '.propina-mesa-servicio',
      '.propina-mesa-error, .propina-mesa-estado', '.propina-mesa-confirmar p']) {
      expect(px(valor(cuerpo(sel), 'font-size')), sel).toBeGreaterThanOrEqual(16);
    }
  });

  it('🔴 los botones de texto del selector («Quitar la propina», «Fijar», la confirmación) a 16 px', () => {
    expect(px(valor(cuerpo('.propina-mesa .btn'), 'font-size'))).toBeGreaterThanOrEqual(16);
  });

  it('🔴 cada pastilla mide al menos 44 px de alto', () => {
    expect(px(valor(cuerpo('.propina-mesa-pill'), 'min-height'))).toBeGreaterThanOrEqual(44);
  });

  it('🔴 el cambio de pastilla dura 180 ms con ease-in-out', () => {
    const transicion = valor(cuerpo('.propina-mesa-pill'), 'transition') ?? '';
    for (const prop of ['background-color', 'border-color', 'color']) {
      expect(transicion).toContain(`${prop} 180ms ease-in-out`);
    }
  });

  it('🔴 con movimiento reducido, sin transición', () => {
    const bloque = CSS.match(/@media \(prefers-reduced-motion: reduce\)\s*{([\s\S]*?)\n}/);
    expect(bloque, 'falta el bloque de movimiento reducido').not.toBeNull();
    expect(valor(cuerpo('.propina-mesa-pill', bloque![1]), 'transition')).toBe('none');
  });
});

describe('C318 · el QR y WhatsApp en la hoja del engranaje', () => {
  it('🔴 el QR de la hoja es más grande que los 160 px de siempre y no se sale de la hoja', () => {
    const regla = cuerpo('.hoja-de-la-mesa .codigo-qr-svg');
    expect(valor(regla, 'width')).toBe('min(232px, 100%)');
    expect(valor(regla, 'height')).toBe('auto');
    expect(valor(regla, 'aspect-ratio')).toBe('1');
  });

  it('🔴 la ayuda del QR en la hoja, a 16 px', () => {
    expect(px(valor(cuerpo('.hoja-de-la-mesa .codigo-qr-ayuda'), 'font-size'))).toBeGreaterThanOrEqual(16);
  });

  it('🔴 el botón de WhatsApp de la hoja: 44 px de alto y a todo el ancho', () => {
    const regla = cuerpo('.miparte-wa');
    expect(px(valor(regla, 'min-height'))).toBeGreaterThanOrEqual(44);
    expect(valor(regla, 'width')).toBe('100%');
    expect(px(valor(regla, 'font-size'))).toBeGreaterThanOrEqual(16);
  });

  it('sólo tokens de la paleta: ningún color suelto', () => {
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
