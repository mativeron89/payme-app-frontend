import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Avatar, GrupoDeAvatares, PALETA_DE_PERSONAS, colorDePersona, inicialesDe } from './Avatar';
import CSS from './avatar.css?raw';

/**
 * Avatar. El círculo con iniciales de las filas de persona (inventario 9.6),
 * con el color por persona de las fichas de la mesa (12.9, D1056 y D1079) y
 * el grupo apilado de esas mismas fichas.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en avatar.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
function contrasteConBlanco(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const canal = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const l = 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
  return 1.05 / (l + 0.05);
}

describe('Avatar · iniciales', () => {
  it('la primera letra de las dos primeras palabras, en mayúscula', () => {
    expect(inicialesDe('Ana López')).toBe('AL');
    expect(inicialesDe('diego torres méndez')).toBe('DT');
  });

  it('con una sola palabra, una letra; los espacios de más no cuentan', () => {
    expect(inicialesDe('Sofía')).toBe('S');
    expect(inicialesDe('  Luis   Pérez ')).toBe('LP');
  });

  it('sin nombre no inventa nada', () => {
    expect(inicialesDe('   ')).toBe('');
  });
});

describe('Avatar · color por persona', () => {
  it('ocho tonos, uno por orden de llegada, y vuelve a empezar', () => {
    expect(PALETA_DE_PERSONAS).toEqual(['#1d4ed8', '#047857', '#b91c1c', '#7e22ce', '#a16207', '#0e7490', '#be185d', '#4d7c0f']);
    expect(colorDePersona(0)).toBe('#1d4ed8');
    expect(colorDePersona(7)).toBe('#4d7c0f');
    expect(colorDePersona(8)).toBe('#1d4ed8');
    expect(colorDePersona(-1)).toBe('#4d7c0f');
  });

  it('las iniciales blancas se leen sobre cada tono (4,5 a 1 o más)', () => {
    for (const tono of PALETA_DE_PERSONAS) expect(contrasteConBlanco(tono), tono).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Avatar · el marcado', () => {
  it('con color por persona: se lee el nombre, no las iniciales', () => {
    expect(renderToStaticMarkup(<Avatar nombre="Ana López" orden={0} />))
      .toBe('<span class="pz-avatar pz-avatar--mediano" role="img" aria-label="Ana López" style="background:#1d4ed8;color:#fff">AL</span>');
  });

  it('sin orden usa los colores de la marca, sin estilo propio', () => {
    expect(renderToStaticMarkup(<Avatar nombre="Ana López" />))
      .toBe('<span class="pz-avatar pz-avatar--mediano" role="img" aria-label="Ana López">AL</span>');
  });

  it('al lado del nombre escrito es decorativo', () => {
    const html = renderToStaticMarkup(<Avatar nombre="Ana López" decorativo tamano="chico" />);
    expect(html).toBe('<span class="pz-avatar pz-avatar--chico" aria-hidden="true">AL</span>');
  });

  it('admite otras iniciales, como «Tú»', () => {
    expect(renderToStaticMarkup(<Avatar nombre="Ana López" iniciales="Tú" tamano="chico" />)).toContain('>Tú</span>');
  });
});

describe('Avatar · grupo apilado', () => {
  const PERSONAS = ['Ana López', 'Luis Pérez', 'Valentina Ríos', 'Carla Méndez', 'Diego Torres'].map((nombre, orden) => ({ nombre, orden }));

  it('muestra hasta el máximo y cuenta el resto', () => {
    const html = renderToStaticMarkup(<GrupoDeAvatares nombre="5 personas en la mesa" personas={PERSONAS} maximo={3} />);
    expect(html).toMatch(/^<span class="pz-avatares" role="img" aria-label="5 personas en la mesa">/);
    expect(html.match(/class="pz-avatar pz-avatar--chico"/g)).toHaveLength(3);
    expect(html).toContain('<span class="pz-avatar pz-avatar--chico pz-avatar--resto" aria-hidden="true">+2</span>');
    expect(html).not.toContain('role="img" aria-label="Ana López"');
  });

  it('si entran todos no hay resto', () => {
    expect(renderToStaticMarkup(<GrupoDeAvatares nombre="2 personas" personas={PERSONAS.slice(0, 2)} />)).not.toContain('pz-avatar--resto');
  });
});

describe('Avatar · las medidas', () => {
  it('redondo, con letra en negrita; sin color, celeste con letra azul', () => {
    const base = regla('.pz-avatar');
    expect(base['border-radius']).toBe('50%');
    expect(base['font-weight']).toBe('700');
    expect(base.background).toBe('var(--teal-l)');
    expect(base.color).toBe('var(--action)');
  });

  it.each([['chico', '24px', '11px'], ['mediano', '42px', '15px'], ['grande', '84px', '30px']])('%s: %s de lado y letra de %s', (tamano, lado, letra) => {
    const r = regla(`.pz-avatar--${tamano}`);
    expect(r.width).toBe(lado);
    expect(r.height).toBe(lado);
    expect(r['font-size']).toBe(letra);
  });

  it('apilados: se pisan 4 px y los separa un borde blanco', () => {
    expect(regla('.pz-avatares .pz-avatar').border).toBe('1.5px solid var(--surface)');
    expect(regla('.pz-avatares .pz-avatar + .pz-avatar')['margin-left']).toBe('-4px');
    expect(regla('.pz-avatar--resto')).toEqual({ background: 'var(--border)', color: 'var(--text)' });
  });
});

describe('Avatar · con foto', () => {
  it('la foto tapa las iniciales, que quedan debajo por si no carga, y se lee el nombre', () => {
    expect(renderToStaticMarkup(<Avatar nombre="Ana López" foto="data:image/svg+xml,%3Csvg/%3E" />))
      .toBe('<span class="pz-avatar pz-avatar--mediano pz-avatar--foto" role="img" aria-label="Ana López">AL<img class="pz-avatar__foto" src="data:image/svg+xml,%3Csvg/%3E" alt=""/></span>');
  });

  it('la foto llena el círculo sin deformarse', () => {
    expect(regla('.pz-avatar--foto')).toEqual({ position: 'relative', overflow: 'hidden' });
    expect(regla('.pz-avatar__foto')).toEqual({ position: 'absolute', inset: '0', width: '100%', height: '100%', 'object-fit': 'cover' });
  });
});

describe('Avatar · ficha «falta»', () => {
  it('lleva su clase y no toma el color de la persona', () => {
    expect(renderToStaticMarkup(<Avatar nombre="Luis Pérez" orden={2} tamano="chico" falta />))
      .toBe('<span class="pz-avatar pz-avatar--chico pz-avatar--falta" role="img" aria-label="Luis Pérez">LP</span>');
  });

  it('medidas de la ficha de quien falta en la mesa (inventario 12.9): borde de rayas gris, fondo blanco y letra gris', () => {
    expect(regla('.pz-avatar--falta')).toEqual({ border: '1.5px dashed var(--text-muted)', background: 'var(--surface)', color: 'var(--text-muted)' });
    expect(regla('.pz-avatares .pz-avatar--falta')).toEqual({ border: '1.5px dashed var(--text-muted)' });
  });

  it('en el grupo cada persona puede faltar', () => {
    const html = renderToStaticMarkup(
      <GrupoDeAvatares nombre="2 de 3 ya eligieron" personas={[{ nombre: 'Ana López', orden: 0 }, { nombre: 'Luis Pérez', orden: 1, falta: true }]} />,
    );
    expect(html).toContain('<span class="pz-avatar pz-avatar--chico pz-avatar--falta" aria-hidden="true">LP</span>');
    expect(html.match(/style="/g)).toHaveLength(1);
  });
});
