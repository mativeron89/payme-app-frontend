import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import GLOBAL from '../styles/global.css?raw';
import { Boton } from './Boton';
import CSS from './boton.css?raw';

/**
 * El Botón de la librería: cuatro jerarquías (principal, secundario, contorno
 * y terciario), dos tonos (primario y de peligro) y dos tamaños.
 *
 * Tres combinaciones son las que Mati eligió el 25/12 mirando las opciones
 * sobre la app real: «Naranja» (principal), «Relieve en todos.» (secundario) y
 * «B, con relieve» (de peligro). Sus medidas son las de esa elección: si una
 * cambia, cambia lo que él eligió. Lo demás es una propuesta armada con
 * formatos que la app ya tiene; aquí se fija de dónde sale cada valor.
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
  if (encontradas.length !== 1) throw new Error(`se esperaba una regla ${selector} en boton.css y hay ${encontradas.length}`);
  return encontradas[0]!;
}

/** El valor de una variable de la app, tal como lo declara la hoja global. */
function deLaApp(valor: string): string {
  const nombre = /^var\((--[\w-]+)\)$/.exec(valor)?.[1];
  if (!nombre) return valor;
  const declarado = new RegExp(`\\n  ${nombre}: (#[0-9a-f]{3,6});`, 'i').exec(GLOBAL)?.[1];
  if (!declarado) throw new Error(`la hoja global no declara ${nombre} como color`);
  return declarado;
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

/** Contraste WCAG 2.1 entre dos colores opacos, con dos decimales. */
function contraste(a: string, b: string): number {
  const luminancia = (color: string) => {
    const [r, g, bl] = canales(deLaApp(color)).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return Math.round(((clara + 0.05) / (oscura + 0.05)) * 100) / 100;
}

const JERARQUIAS = ['principal', 'secundario', 'contorno', 'terciario'] as const;
const TONOS = ['primario', 'peligro'] as const;
const colores = (jerarquia: string, tono: string) => regla(`.pz-boton--${jerarquia}.pz-boton--${tono}`);

describe('Boton · el marcado', () => {
  it('sin pedir nada es el principal, primario y grande, y no envía formularios', () => {
    expect(renderToStaticMarkup(<Boton>Finalizar</Boton>))
      .toBe('<button type="button" class="pz-boton pz-boton--principal pz-boton--primario pz-boton--grande">Finalizar</button>');
  });

  it.each(JERARQUIAS.flatMap((j) => TONOS.map((t) => [j, t] as const)))('%s · %s lleva sus dos clases', (jerarquia, tono) => {
    const html = renderToStaticMarkup(<Boton jerarquia={jerarquia} tono={tono}>Guardar</Boton>);
    expect(html).toBe(`<button type="button" class="pz-boton pz-boton--${jerarquia} pz-boton--${tono} pz-boton--grande">Guardar</button>`);
  });

  it('tamaño chico y todo el ancho se piden aparte', () => {
    const html = renderToStaticMarkup(<Boton jerarquia="secundario" tamano="chico" anchoCompleto>Invitar</Boton>);
    expect(html).toContain('class="pz-boton pz-boton--secundario pz-boton--primario pz-boton--chico pz-boton--ancho"');
  });

  it('acepta lo que acepta un botón: enviar, apagado y un nombre accesible', () => {
    const html = renderToStaticMarkup(<Boton type="submit" disabled aria-label="Guardar el viaje">Guardar</Boton>);
    expect(html).toContain('type="submit"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-label="Guardar el viaje"');
  });

  it('el ícono va antes del texto, o después si se pide, y el lector de pantalla no lo lee', () => {
    const dibujo = <svg data-dibujo="" />;
    expect(renderToStaticMarkup(<Boton icono={dibujo}>Agregar gasto</Boton>))
      .toContain('><span class="pz-boton__icono" aria-hidden="true"><svg data-dibujo=""></svg></span>Agregar gasto</button>');
    expect(renderToStaticMarkup(<Boton icono={dibujo} ladoDelIcono="derecha">Ver todo</Boton>))
      .toContain('>Ver todo<span class="pz-boton__icono" aria-hidden="true"><svg data-dibujo=""></svg></span></button>');
    expect(renderToStaticMarkup(<Boton>Ver todo</Boton>)).not.toContain('pz-boton__icono');
  });

  it('ocupado: avisa que trabaja y no admite un segundo toque', () => {
    const html = renderToStaticMarkup(<Boton tono="peligro" ocupado>Cerrar viaje</Boton>);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('>Cerrar viaje</button>');
  });

  it('sin ocupado no anuncia nada de más', () => {
    expect(renderToStaticMarkup(<Boton jerarquia="secundario">Revisar tickets</Boton>)).not.toMatch(/aria-busy|disabled/);
  });
});

describe('Boton · las medidas que Mati eligió el 25/12', () => {
  it('esquina 18, letra 15 y 700, alto 51', () => {
    const base = regla('.pz-boton');
    expect(base['border-radius']).toBe('18px');
    expect(base['font-size']).toBe('15px');
    expect(base['font-weight']).toBe('700');
    expect(base['min-height']).toBe('51px');
    expect(base.background).toBe('var(--pz-fondo)');
    expect(base.color).toBe('var(--pz-letra)');
    expect(base.border).toBe('1.5px solid var(--pz-borde)');
    expect(base['font-family']).toBe('var(--font-display)');
    // El tamaño grande es el elegido: no hay regla que lo cambie.
    expect(REGLAS.has('.pz-boton--grande')).toBe(false);
  });

  it('«Relieve en todos.»: principal y secundario llevan el labio de 3 y la sombra', () => {
    expect(regla('.pz-boton--principal, .pz-boton--secundario')).toEqual({
      'box-shadow': '0 3px 0 var(--pz-labio), 0 2px 6px rgba(16, 30, 59, 0.08)',
    });
  });

  it('principal · «Naranja»: fondo naranja, letra blanca, labio #c9501f', () => {
    expect(colores('principal', 'primario')).toEqual({
      '--pz-fondo': 'rgb(240, 112, 60)', '--pz-letra': '#fff', '--pz-borde': 'rgb(240, 112, 60)', '--pz-labio': '#c9501f',
    });
  });

  it('secundario · «Relieve en todos.»: blanco, letra azul, borde y labio #cbd5e1', () => {
    expect(colores('secundario', 'primario')).toEqual({
      '--pz-fondo': '#fff', '--pz-letra': 'rgb(16, 30, 59)', '--pz-borde': '#cbd5e1', '--pz-labio': '#cbd5e1',
    });
  });

  it('de peligro · «B, con relieve»: rosa, letra roja, labio #ecc3bb', () => {
    expect(colores('principal', 'peligro')).toEqual({
      '--pz-fondo': '#fbe7e4', '--pz-letra': '#b3452f', '--pz-borde': 'rgba(179, 69, 47, 0.22)', '--pz-labio': '#ecc3bb',
    });
  });

  it('a todo el ancho cuando se pide, y sin candado ni otro dibujo propio', () => {
    expect(regla('.pz-boton--ancho')).toEqual({ display: 'flex', width: '100%' });
    expect(CSS).not.toMatch(/url\(|content:\s*['"][^'"]/);
  });

  it('el contraste de la letra está medido, también donde no llega a 4,5', () => {
    const medir = (jerarquia: string, tono: string) => {
      const r = colores(jerarquia, tono);
      return contraste(r['--pz-letra']!, r['--pz-fondo']!);
    };
    // Blanco sobre naranja queda debajo de AA para letra de 15 px. Es la
    // elección vigente (D236 y «Naranja»): se mide para que se vea, no se tapa.
    expect(medir('principal', 'primario')).toBe(2.96);
    expect(medir('secundario', 'primario')).toBe(16.52);
    expect(medir('principal', 'peligro')).toBe(4.63);
  });
});

describe('Boton · lo propuesto sale de formatos que la app ya tiene', () => {
  it('contorno: sin relleno, con el borde y la letra de `.btn-outline`', () => {
    expect(GLOBAL).toMatch(/\n\.btn-outline \{\n  background: none;\n  border: 1\.5px solid var\(--action\);\n  color: var\(--action\);\n\}/);
    expect(colores('contorno', 'primario')).toEqual({
      '--pz-fondo': 'transparent', '--pz-letra': 'var(--action)', '--pz-borde': 'var(--action)',
    });
  });

  it('terciario: sin caja, con la letra de enlace de `.login-toggle` en el ingreso', () => {
    expect(GLOBAL).toMatch(/\n\.ingreso-pie \.login-toggle \{\n  font-size: 13\.5px;\n  color: var\(--link\);/);
    expect(colores('terciario', 'primario')).toEqual({
      '--pz-fondo': 'transparent', '--pz-letra': 'var(--link)', '--pz-borde': 'transparent',
    });
  });

  it('de peligro, las tres que la app no tiene: sólo cambia la letra (y el borde en contorno)', () => {
    const letra = colores('principal', 'peligro')['--pz-letra']!;
    expect(colores('secundario', 'peligro')).toEqual({ ...colores('secundario', 'primario'), '--pz-letra': letra });
    expect(colores('contorno', 'peligro')).toEqual({ ...colores('contorno', 'primario'), '--pz-letra': letra, '--pz-borde': letra });
    expect(colores('terciario', 'peligro')).toEqual({ ...colores('terciario', 'primario'), '--pz-letra': letra });
  });

  it('contorno y terciario no llevan relieve, como en la app', () => {
    for (const [selector, [declaraciones]] of REGLAS) {
      if (/contorno|terciario/.test(selector)) expect(declaraciones, selector).not.toHaveProperty('box-shadow');
    }
    expect(regla('.pz-boton')).not.toHaveProperty('box-shadow');
  });

  it('las letras propuestas llegan a 4,5 sobre blanco', () => {
    for (const j of ['secundario', 'contorno', 'terciario'] as const) {
      for (const t of TONOS) expect(contraste(colores(j, t)['--pz-letra']!, '#fff'), `${j} ${t}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chico: la letra de `.btn-sm` y el alto mínimo para tocar de la app', () => {
    expect(GLOBAL).toMatch(/\n\.btn-sm \{\n  padding: 12px;\n  font-size: 13px;\n\}/);
    expect(GLOBAL).toMatch(/\n  --tap-min: 44px;/);
    expect(regla('.pz-boton--chico')).toEqual({ 'min-height': 'var(--tap-min)', padding: '6px 12px', 'font-size': '13px' });
  });
});

describe('Boton · los estados, todos propuestos', () => {
  it.each([
    ['presionado', '.pz-boton:active:not(:disabled)'],
    ['presionado con relieve', '.pz-boton--principal:active:not(:disabled), .pz-boton--secundario:active:not(:disabled)'],
    ['foco', '.pz-boton:focus-visible'],
    ['apagado', '.pz-boton:disabled'],
    ['ocupado', ".pz-boton[aria-busy='true']"],
  ])('%s', (_, selector) => expect(Object.keys(regla(selector)).length).toBeGreaterThan(0));

  it('el foco se ve: anillo de 2 px separado del labio', () => {
    expect(regla('.pz-boton:focus-visible')).toEqual({ outline: '2px solid var(--action)', 'outline-offset': '4px' });
  });

  it('el giro de ocupado se detiene si la persona pidió menos movimiento', () => {
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n  \.pz-boton\[aria-busy='true'\]::before \{\n    animation: none;/);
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

  it('la pieza no trae ganchos del catálogo: los estados quietos se arman allá', () => {
    expect(CSS).not.toMatch(/data-muestra|cat-/);
  });
});

describe('Boton · formatos de la app sin lugar todavía', () => {
  it('con `formato` lleva la clase del formato y deja las de jerarquía y tono', () => {
    expect(renderToStaticMarkup(<Boton formato="marino">Continuar</Boton>))
      .toBe('<button type="button" class="pz-boton pz-boton--marino pz-boton--grande">Continuar</button>');
    expect(renderToStaticMarkup(<Boton formato="gris" jerarquia="secundario" tono="peligro" anchoCompleto>Cancelar</Boton>))
      .toBe('<button type="button" class="pz-boton pz-boton--gris pz-boton--grande pz-boton--ancho">Cancelar</button>');
  });

  it('sin `formato` nada cambia: el botón sigue siendo el principal elegido', () => {
    expect(renderToStaticMarkup(<Boton>Finalizar</Boton>))
      .toBe('<button type="button" class="pz-boton pz-boton--principal pz-boton--primario pz-boton--grande">Finalizar</button>');
  });

  it('las medidas son las de `.btn` hoy: 16 de aire y esquina de 10, sin relieve', () => {
    expect(regla('.pz-boton--marino, .pz-boton--gris')).toEqual({ 'min-height': '0', padding: '16px', 'border-radius': 'var(--radius-sm)' });
    expect(GLOBAL).toMatch(/\n\.btn \{\n  width: 100%;\n  padding: 16px;\n  border-radius: var\(--radius-sm\);/);
    expect(CSS.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\.pz-boton--(?:marino|gris)[^{}]*\{[^}]*box-shadow/);
  });

  it('marino: el azul sin borde de `.btn-navy`', () => {
    expect(regla('.pz-boton--marino')).toEqual({ '--pz-fondo': 'var(--navy)', '--pz-letra': '#fff', '--pz-borde': 'var(--navy)', 'border-width': '0' });
    expect(GLOBAL).toMatch(/\n\.btn-navy \{\n  background: var\(--navy\);\n  color: #fff;\n\}/);
    expect(contraste('#fff', deLaApp('var(--navy)'))).toBeGreaterThanOrEqual(4.5);
  });

  it('gris: el gris claro con borde de `.btn-ghost`', () => {
    expect(regla('.pz-boton--gris')).toEqual({ '--pz-fondo': 'var(--gray-l)', '--pz-letra': 'var(--navy)', '--pz-borde': 'var(--gray-b)' });
    expect(GLOBAL).toMatch(/\n\.btn-ghost \{\n  background: var\(--gray-l\);\n  color: var\(--navy\);\n  border: 1\.5px solid var\(--gray-b\);\n\}/);
    expect(contraste(deLaApp('var(--navy)'), deLaApp('var(--gray-l)'))).toBeGreaterThanOrEqual(4.5);
  });

  it('presionado se achica apenas, como los botones de hoy, en vez de bajar', () => {
    expect(regla('.pz-boton--marino:active:not(:disabled), .pz-boton--gris:active:not(:disabled)')).toEqual({ transform: 'scale(0.98)' });
    expect(GLOBAL).toMatch(/\n\.btn:active \{\n  transform: scale\(0\.98\);\n\}/);
  });
});
