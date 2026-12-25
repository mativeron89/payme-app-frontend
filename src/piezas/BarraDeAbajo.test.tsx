import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BarraDeAbajo, type TextosDeLaBarra } from './BarraDeAbajo';
import FUENTE from './BarraDeAbajo.tsx?raw';
import CSS from './barra-de-abajo.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * La barra de abajo de la app (inventario 16 n.º 1): cuatro lugares y el círculo
 * de Escanear de 64 px medio apoyado (D846), con su degradado (D694, D1023) y la
 * etiqueta igual a las demás (D1129). El número rojo va en Amigos (D230).
 * Medidas tomadas de la app; la pieza va como propuesta.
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

const nada = () => undefined;
// Los textos de la app, que la pieza recibe: no trae ninguno propio.
const TEXTOS: TextosDeLaBarra = {
  navegacion: 'Navegación principal', inicio: 'Inicio', mesas: 'Mesas', escanear: 'Escanear', amigos: 'Amigos', mas: 'Más',
  amigosConPendientes: (cantidad) => (cantidad === 1 ? 'Amigos, 1 solicitud pendiente' : `Amigos, ${cantidad} solicitudes pendientes`),
};
const barra = (pendientes?: number, activo: 'inicio' | 'mesas' | 'amigos' | 'mas' | null = 'inicio', textos = TEXTOS) =>
  renderToStaticMarkup(<BarraDeAbajo activo={activo} pendientes={pendientes} textos={textos} alElegir={nada} alEscanear={nada} />);

describe('BarraDeAbajo · el marcado', () => {
  it('es la navegación principal, con cinco botones en el orden de la app', () => {
    const html = barra();
    expect(html).toContain('<nav class="pz-barra-fila" aria-label="Navegación principal">');
    const etiquetas = [...html.matchAll(/<span class="pz-barra-etiqueta">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(etiquetas).toEqual(['Inicio', 'Mesas', 'Escanear', 'Amigos', 'Más']);
    expect(html.match(/<button type="button"/g)).toHaveLength(5);
  });

  it('todo texto llega de afuera: en otro idioma no queda ninguno en español', () => {
    const html = barra(2, 'inicio', {
      navegacion: 'Main navigation', inicio: 'Home', mesas: 'Tables', escanear: 'Scan', amigos: 'Friends', mas: 'More',
      amigosConPendientes: (cantidad) => `Friends, ${cantidad} pending requests`,
    });
    expect([...html.matchAll(/<span class="pz-barra-etiqueta">([^<]+)<\/span>/g)].map((m) => m[1]))
      .toEqual(['Home', 'Tables', 'Scan', 'Friends', 'More']);
    expect(html).toContain('aria-label="Main navigation"');
    expect(html).toContain('aria-label="Friends, 2 pending requests"');
    for (const fijo of ['Inicio', 'Mesas', 'Escanear', 'Amigos', 'Navegación', 'solicitud']) {
      expect(html, fijo).not.toContain(fijo);
      expect(FUENTE.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), fijo).not.toMatch(new RegExp("['\"`>]" + fijo));
    }
  });

  it('marca un solo lugar como la página actual; en un paso de flujo, ninguno', () => {
    expect(barra(0, 'mesas').match(/aria-current="page"/g)).toHaveLength(1);
    expect(barra(0, 'mesas')).toMatch(/class="pz-barra-lugar pz-barra-lugar--activo" aria-current="page">.*?Mesas/);
    expect(barra(0, null)).not.toContain('aria-current');
  });

  it('el número rojo va en Amigos, y el nombre del botón dice la cantidad exacta', () => {
    expect(barra(0)).not.toContain('pz-barra-numero');
    expect(barra(1)).toContain('aria-label="Amigos, 1 solicitud pendiente"');
    expect(barra(3)).toContain('aria-label="Amigos, 3 solicitudes pendientes"');
    expect(barra(3)).toContain('<span class="pz-barra-numero" aria-hidden="true">3</span>');
    expect(barra(12)).toContain('aria-label="Amigos, 12 solicitudes pendientes"');
    expect(barra(12)).toContain('<span class="pz-barra-numero" aria-hidden="true">9+</span>');
  });
});

describe('BarraDeAbajo · las medidas de la app', () => {
  it('el círculo de Escanear mide 64 px, sube 32 y lleva el degradado', () => {
    expect(regla('.pz-barra-circulo')).toMatchObject({
      width: '64px', height: '64px', top: '-32px',
      background: 'linear-gradient(135deg, var(--escanear-inicio) 0%, #cf4f17 100%)',
      'box-shadow': 'var(--sh-fab)',
    });
  });

  it('la etiqueta de Escanear es la misma regla que las demás', () => {
    expect(regla('.pz-barra-etiqueta')).toMatchObject({ 'font-family': 'var(--font-body)', 'font-size': 'var(--fs-xs)' });
    expect(CSS).not.toMatch(/\.pz-barra-escanear \.pz-barra-etiqueta/);
  });

  it('el lugar activo va en naranja oscuro y negrita; los demás, en gris', () => {
    expect(regla('.pz-barra-lugar, .pz-barra-escanear').color).toBe('var(--text-muted)');
    expect(regla('.pz-barra-lugar--activo')).toMatchObject({ color: 'var(--brand-ink)', 'font-weight': '700' });
  });

  it('el número es rojo con aro blanco, y el foco se ve', () => {
    expect(regla('.pz-barra-numero')).toMatchObject({ background: 'var(--danger)', 'box-shadow': '0 0 0 2px var(--surface)' });
    expect(regla('.pz-barra-lugar:focus-visible, .pz-barra-escanear:focus-visible').outline).toBe('2px solid var(--action)');
  });
});

describe('BarraDeAbajo · las variables', () => {
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
