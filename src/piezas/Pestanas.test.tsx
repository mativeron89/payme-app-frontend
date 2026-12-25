import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PanelDePestana, Pestanas, pestanaConTecla } from './Pestanas';
import CSS from './pestanas.css?raw';

/**
 * Pestañas (Tabs). Salen de la solapa pegada a la tarjeta (inventario 8.1,
 * D283 y D299): 40 px de alto, letra de 15 en negrita, la elegida en blanco
 * sobre el azul del encabezado.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en pestanas.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

const TRES = [{ id: 'pago', etiqueta: 'Pago' }, { id: 'estadisticas', etiqueta: 'Estadísticas' }, { id: 'viajes', etiqueta: 'Viajes' }];
const nada = () => undefined;

describe('Pestañas · con teclado', () => {
  it('las flechas pasan a la de al lado y dan la vuelta en los bordes', () => {
    expect(pestanaConTecla('ArrowRight', 0, 3)).toBe(1);
    expect(pestanaConTecla('ArrowRight', 2, 3)).toBe(0);
    expect(pestanaConTecla('ArrowLeft', 1, 3)).toBe(0);
    expect(pestanaConTecla('ArrowLeft', 0, 3)).toBe(2);
  });

  it('Inicio y Fin van a la primera y a la última', () => {
    expect(pestanaConTecla('Home', 2, 3)).toBe(0);
    expect(pestanaConTecla('End', 0, 3)).toBe(2);
  });

  it('cualquier otra tecla no mueve nada', () => {
    expect(pestanaConTecla('Enter', 1, 3)).toBeNull();
    expect(pestanaConTecla('a', 1, 3)).toBeNull();
    expect(pestanaConTecla('ArrowDown', 1, 3)).toBeNull();
  });
});

describe('Pestañas · el marcado', () => {
  it('una lista de pestañas con nombre; sólo la elegida recibe el foco del tabulador', () => {
    const html = renderToStaticMarkup(<Pestanas nombre="Secciones de Inicio" pestanas={TRES} elegida="estadisticas" alElegir={nada} />);
    expect(html).toMatch(/^<div class="pz-pestanas" role="tablist" aria-label="Secciones de Inicio">/);
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toContain('<button type="button" role="tab" id="pz-pestana-pago" aria-selected="false" tabindex="-1" class="pz-pestana">Pago</button>');
    expect(html).toContain('<button type="button" role="tab" id="pz-pestana-estadisticas" aria-selected="true" tabindex="0" class="pz-pestana pz-pestana--elegida">Estadísticas</button>');
  });

  it('con dos pestañas sirve igual', () => {
    const html = renderToStaticMarkup(<Pestanas nombre="Balance" pestanas={TRES.slice(0, 2)} elegida="pago" alElegir={nada} />);
    expect(html.match(/role="tab"/g)).toHaveLength(2);
  });

  it('cada pestaña se une con su panel y el panel con su pestaña', () => {
    const lista = renderToStaticMarkup(<Pestanas nombre="Inicio" prefijo="inicio" pestanas={TRES} elegida="pago" alElegir={nada} conPaneles />);
    expect(lista).toContain('id="inicio-pestana-pago" aria-selected="true" aria-controls="inicio-panel-pago"');
    const panel = renderToStaticMarkup(<PanelDePestana prefijo="inicio" id="pago" elegida="pago">Tu mesa</PanelDePestana>);
    expect(panel).toBe('<div class="pz-pestanas__panel" role="tabpanel" id="inicio-panel-pago" aria-labelledby="inicio-pestana-pago" tabindex="0">Tu mesa</div>');
  });

  it('el panel es la tarjeta blanca que cuelga de la solapa, sin esquina debajo de la primera o la última', () => {
    expect(renderToStaticMarkup(<PanelDePestana id="pago" elegida="pago" costura="izquierda">Tu mesa</PanelDePestana>))
      .toContain('class="pz-pestanas__panel pz-pestanas__panel--costura-izquierda"');
    const panel = regla('.pz-pestanas__panel');
    expect(panel.background).toBe('var(--surface)');
    expect(panel['border-radius']).toBe('var(--r-lg)');
    expect(regla('.pz-pestanas__panel--costura-izquierda')).toEqual({ 'border-top-left-radius': '0' });
    expect(regla('.pz-pestanas__panel--costura-derecha')).toEqual({ 'border-top-right-radius': '0' });
  });

  it('el panel de una pestaña que no está elegida queda oculto', () => {
    expect(renderToStaticMarkup(<PanelDePestana prefijo="inicio" id="viajes" elegida="pago">Tus viajes</PanelDePestana>)).toContain(' hidden=""');
  });
});

describe('Pestañas · las medidas del formato 8.1', () => {
  it('40 px de alto, letra de 15 en negrita y esquinas de 12 sólo arriba', () => {
    const p = regla('.pz-pestana');
    expect(p.height).toBe('40px');
    expect(p['font-size']).toBe('15px');
    expect(p['font-weight']).toBe('700');
    expect(p['font-family']).toBe('var(--font-display)');
    expect(p['border-radius']).toBe('12px 12px 0 0');
    expect(p.color).toBe('var(--on-dark-muted)');
    expect(p.background).toBe('none');
  });

  it('la elegida: blanca con letra azul', () => {
    expect(regla('.pz-pestana--elegida')).toEqual({ background: 'var(--surface)', color: 'var(--text)' });
  });

  it('se reparten el ancho en partes iguales', () => {
    const lista = regla('.pz-pestanas');
    expect(lista.display).toBe('grid');
    expect(lista['grid-auto-columns']).toBe('minmax(0, 1fr)');
    expect(lista['grid-auto-flow']).toBe('column');
  });

  it('con número, ninguna pestaña queda más angosta que su texto: en un teléfono de 320 px «Solicitudes» y su número no entran en un tercio', () => {
    expect(regla('.pz-pestanas:has(.pz-pestana__numero)')).toEqual({ 'grid-auto-columns': 'minmax(min-content, 1fr)' });
  });

  it('el dedo tiene 45 px aunque la solapa mida 40, y el foco se ve sobre el azul', () => {
    expect(regla('.pz-pestana::after').top).toBe('-5px');
    // Si la solapa recortara lo que sobresale, esos 5 px de arriba dejarían de tocarse.
    expect(regla('.pz-pestana').overflow).toBeUndefined();
    // Como `.btab`: el nombre va centrado también cuando ocupa más que la solapa
    // («Estadísticas» en un teléfono de 320 px), en vez de salirse por la derecha.
    expect(regla('.pz-pestana').display).toBe('flex');
    expect(regla('.pz-pestana')['justify-content']).toBe('center');
    expect(CSS).toMatch(/\.pz-pestana:focus-visible \{\n  outline: 2px solid var\(--action-2\);/);
  });
});

describe('Pestañas · con número (inventario 12.11)', () => {
  const CON_NUMERO = [{ id: 'amigos', etiqueta: 'Amigos' }, { id: 'solicitudes', etiqueta: 'Solicitudes', cantidad: 2, nombreDeLaCantidad: '2 pendientes' }];

  it('el número va dentro de su pestaña y se lee con su nombre completo', () => {
    const html = renderToStaticMarkup(<Pestanas nombre="Amigos" pestanas={CON_NUMERO} elegida="amigos" alElegir={nada} />);
    expect(html).toContain('>Solicitudes<span class="pz-pestana__numero" aria-label="2 pendientes">2</span></button>');
    expect(html).toContain('>Amigos</button>');
  });

  it('en cero no se dibuja', () => {
    const html = renderToStaticMarkup(
      <Pestanas nombre="Amigos" pestanas={[{ id: 'solicitudes', etiqueta: 'Solicitudes', cantidad: 0, nombreDeLaCantidad: '0 pendientes' }]} elegida="solicitudes" alElegir={nada} />,
    );
    expect(html).not.toContain('pz-pestana__numero');
  });

  it('medidas del número azul: círculo de 18 px, número blanco de 12 en negrita', () => {
    expect(regla('.pz-pestana__numero')).toEqual({
      'box-sizing': 'border-box', flex: 'none', 'min-width': '18px', height: '18px', 'margin-left': '6px', padding: '0 5px', 'border-radius': 'var(--r-full)',
      background: 'var(--action)', color: 'var(--brand-fg)', 'font-size': 'var(--fs-xs)', 'font-weight': '700', 'line-height': '18px',
      'text-align': 'center', 'font-variant-numeric': 'tabular-nums',
    });
  });

  it('en una pestaña sin elegir el círculo se invierte: sobre el azul del encabezado el azul no se vería', () => {
    expect(regla('.pz-pestana:not(.pz-pestana--elegida) .pz-pestana__numero')).toEqual({ background: 'var(--on-dark)', color: 'var(--navy)' });
  });
});
