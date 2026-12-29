import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import AYUDA from '../ayuda/ayuda.css?raw';
import CREAR from '../screens/viajes/crear.css?raw';
import GLOBAL from '../styles/global.css?raw';
import { BotonDeIcono } from './BotonDeIcono';
import CSS from './boton-de-icono.css?raw';

/**
 * El Botón de ícono de la librería: un dibujo sin texto, con nombre para el
 * lector de pantalla y 44 px para tocar.
 *
 * Mati todavía no eligió ninguno: todo es una propuesta armada con los botones
 * de ícono que la app ya tiene. Aquí se fija de cuál sale cada valor.
 */

/** Todas las reglas de la hoja, sin comentarios: selector → declaraciones. */
const REGLAS = new Map<string, Record<string, string>[]>();
for (const [, selectores, cuerpo] of CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const declaraciones = Object.fromEntries(
    cuerpo!.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const corte = d.indexOf(':');
      return [d.slice(0, corte).trim(), d.slice(corte + 1).trim()];
    }),
  );
  const selector = selectores!.trim().replace(/\s+/g, ' ');
  REGLAS.set(selector, [...(REGLAS.get(selector) ?? []), declaraciones]);
}

/** Las declaraciones de una regla, por su selector exacto. Tiene que haber una sola. */
function regla(selector: string): Record<string, string> {
  const encontradas = REGLAS.get(selector) ?? [];
  if (encontradas.length !== 1) throw new Error(`se esperaba una regla ${selector} en boton-de-icono.css y hay ${encontradas.length}`);
  return encontradas[0]!;
}

/** El valor de una variable de color de la app, tal como lo declara la hoja global. */
function deLaApp(valor: string): string {
  const nombre = /^var\((--[\w-]+)\)$/.exec(valor)?.[1];
  if (!nombre) return valor;
  const declarado = new RegExp(`\\n  ${nombre}: (#[0-9a-f]{6});`, 'i').exec(GLOBAL)?.[1];
  if (!declarado) throw new Error(`la hoja global no declara ${nombre} como color`);
  return declarado;
}

/** Contraste WCAG 2.1 entre dos colores `#rrggbb`, con dos decimales. */
function contraste(a: string, b: string): number {
  const luminancia = (color: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const s = parseInt(deLaApp(color).slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((clara + 0.05) / (oscura + 0.05)) * 100) / 100;
}

const TONOS = ['neutro', 'tenue', 'peligro', 'sobreOscuro'] as const;
const dibujo = <svg data-dibujo="" />;

describe('BotonDeIcono · el marcado', () => {
  it('sin pedir nada es el neutro, lleva su nombre y no envía formularios', () => {
    expect(renderToStaticMarkup(<BotonDeIcono nombre="Cerrar" icono={dibujo} />)).toBe(
      '<button type="button" class="pz-boton-icono pz-boton-icono--neutro" aria-label="Cerrar"><svg data-dibujo=""></svg></button>',
    );
  });

  it.each(TONOS)('el tono %s lleva su clase', (tono) => {
    expect(renderToStaticMarkup(<BotonDeIcono nombre="Volver" icono={dibujo} tono={tono} />))
      .toContain(`class="pz-boton-icono pz-boton-icono--${tono}"`);
  });

  it('acepta lo que acepta un botón: enviar, apagado y lo que abre', () => {
    const html = renderToStaticMarkup(<BotonDeIcono nombre="Borrar" icono={dibujo} type="submit" disabled aria-expanded="false" />);
    expect(html).toContain('type="submit"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-expanded="false"');
  });

  it('el nombre no se puede pisar ni dejar vacío desde afuera', () => {
    // @ts-expect-error · el nombre accesible va por `nombre`, que es obligatorio.
    const sinNombre = <BotonDeIcono icono={dibujo} />;
    expect(sinNombre).toBeTruthy();
    const pisado = { 'aria-label': 'Otro' } as object;
    expect(renderToStaticMarkup(<BotonDeIcono nombre="Cerrar" icono={dibujo} {...pisado} />)).toContain('aria-label="Cerrar"');
  });
});

describe('BotonDeIcono · la caja sale de los botones de ícono de la app', () => {
  it('44 por 44, redondo y sin caja a la vista, como el tacho de Avisos (D178)', () => {
    expect(GLOBAL).toMatch(/\n\.aviso-borrar \{[^}]*\n  width: var\(--tap-min\);\n  height: var\(--tap-min\);[^}]*\n  border: 0;\n  border-radius: 50%;\n  background: transparent;\n  color: var\(--text-muted\);/);
    expect(GLOBAL).toMatch(/\n  --tap-min: 44px;/);
    const base = regla('.pz-boton-icono');
    expect(base.width).toBe('var(--tap-min)');
    expect(base.height).toBe('var(--tap-min)');
    expect(base['border-radius']).toBe('50%');
    expect(base.border).toBe('0');
    expect(base.padding).toBe('0');
    expect(base.background).toBe('transparent');
    expect(base.color).toBe('var(--pz-letra)');
    expect(base.flex).toBe('none');
  });

  it('neutro: el color del texto, como la cruz de la guía', () => {
    expect(AYUDA).toMatch(/\n\.guia-cerrar \{[^}]*width: 44px; height: 44px;[^}]*color: var\(--text\);/);
    expect(regla('.pz-boton-icono--neutro')).toEqual({ '--pz-letra': 'var(--text)' });
  });

  it('tenue: el gris de apoyo, como el tacho de Avisos', () => {
    expect(regla('.pz-boton-icono--tenue')).toEqual({ '--pz-letra': 'var(--text-muted)' });
  });

  it('de peligro: el rojo, como la cruz que quita el tutorial de Inicio', () => {
    expect(AYUDA).toMatch(/\n\.tarjeta-tutorial-quitar \{[^}]*width: 44px; height: 44px;[^}]*color: var\(--danger\);/);
    expect(regla('.pz-boton-icono--peligro')).toEqual({ '--pz-letra': 'var(--danger)' });
  });

  it('sobre fondo oscuro: blanco, como la flecha de volver del encabezado (D1094)', () => {
    expect(GLOBAL).toMatch(/\n\.hdr-back \{[^}]*\n  min-height: var\(--tap-min\);[^}]*\n  color: var\(--on-dark\);/);
    expect(regla('.pz-boton-icono--sobreOscuro')).toEqual({ '--pz-letra': 'var(--on-dark)' });
  });

  it('los cuatro dibujos se ven: 3 a 1 o más contra su fondo', () => {
    expect(contraste('var(--text)', 'var(--surface)')).toBeGreaterThanOrEqual(3);
    expect(contraste('var(--text-muted)', 'var(--surface)')).toBe(6.29);
    expect(contraste('var(--danger)', 'var(--surface)')).toBe(5.44);
    expect(contraste('var(--on-dark)', 'var(--navy)')).toBeGreaterThanOrEqual(3);
  });
});

describe('BotonDeIcono · los estados, todos propuestos', () => {
  it('presionado: el fondo de la pantalla de atrás, como «Quitar» al crear un viaje', () => {
    expect(CREAR).toMatch(/\n\.vjc-quitar:active \{\n  background: var\(--bg\);\n\}/);
    expect(regla('.pz-boton-icono:active:not(:disabled)')).toEqual({ background: 'var(--bg)' });
  });

  it('presionado sobre fondo oscuro: el blanco al 14 %, como el ojo del saldo de la app', () => {
    expect(GLOBAL).toMatch(/\n\.eye-btn \{\n  background: rgba\(255, 255, 255, 0\.14\);/);
    expect(regla('.pz-boton-icono--sobreOscuro:active:not(:disabled)')).toEqual({ background: 'rgba(255, 255, 255, 0.14)' });
  });

  it('foco: el anillo azul por dentro, como el tacho de Avisos', () => {
    expect(GLOBAL).toMatch(/\n\.aviso-borrar:focus-visible \{\n  outline: 2px solid var\(--action\);\n  outline-offset: -4px;\n\}/);
    expect(regla('.pz-boton-icono:focus-visible')).toEqual({ outline: '2px solid var(--action)', 'outline-offset': '-4px' });
  });

  it('foco sobre fondo oscuro: el anillo turquesa del encabezado', () => {
    expect(GLOBAL).toMatch(/\n\.hdr button:focus-visible,\n\.btab:focus-visible \{\n  outline: 2px solid var\(--action-2\);\n  outline-offset: 2px;\n\}/);
    expect(regla('.pz-boton-icono--sobreOscuro:focus-visible')).toEqual({ outline: '2px solid var(--action-2)', 'outline-offset': '2px' });
    // Las dos reglas pesan lo mismo: la del fondo oscuro va después para ganar.
    const orden = [...REGLAS.keys()];
    expect(orden.indexOf('.pz-boton-icono--sobreOscuro:focus-visible')).toBeGreaterThan(orden.indexOf('.pz-boton-icono:focus-visible'));
    expect(orden.indexOf('.pz-boton-icono--sobreOscuro:active:not(:disabled)')).toBeGreaterThan(orden.indexOf('.pz-boton-icono:active:not(:disabled)'));
  });

  it('apagado: a la mitad, como el tacho de Avisos', () => {
    expect(GLOBAL).toMatch(/\n\.aviso-borrar:disabled \{\n  cursor: default;\n  opacity: 0\.5;\n\}/);
    expect(regla('.pz-boton-icono:disabled')).toEqual({ cursor: 'default', opacity: '0.5' });
  });

  it('cada variable que usa la hoja existe: las de la app en su hoja global, las propias (`--pz-`) aquí mismo', () => {
    // Una variable que no existe anula la regla entera sin dar error.
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    const declarada = (v: string, hoja: string) => new RegExp(`(?:^|[\\s;{])${v}:`).test(hoja);
    expect(usadas.filter(v => !declarada(v, v.startsWith('--pz-') ? CSS : GLOBAL))).toEqual([]);
    expect(declarada('--sp-5', GLOBAL)).toBe(false);
    expect(declarada('--pz-letra', GLOBAL)).toBe(false);
  });

  it('la pieza no trae ganchos del catálogo ni dibujos propios', () => {
    expect(CSS).not.toMatch(/data-muestra|(?<![\w-])cat-|url\(|(?<![\w-])content:/);
  });
});
