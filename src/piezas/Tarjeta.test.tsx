import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Tarjeta, TarjetaDeMesa, TarjetaDeViaje } from './Tarjeta';
import CSS from './tarjeta.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * Las tres tarjetas salen de formatos que la app ya usa: `.card` (inventario 7
 * n.º 1), la mesa en tarjeta suelta (9 n.º 5) con el avance y el vencimiento de
 * la tarjeta de título de la mesa (6 n.º 3), y la tarjeta del viaje (7 n.º 2).
 * Ninguna está ratificada: van como propuestas.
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

describe('Tarjeta · la base', () => {
  it('es una caja con relleno; sin relleno deja que el contenido llegue al borde', () => {
    expect(renderToStaticMarkup(<Tarjeta>Hola</Tarjeta>)).toBe('<div class="pz-tarjeta pz-tarjeta--con-relleno">Hola</div>');
    expect(renderToStaticMarkup(<Tarjeta relleno={false}>Hola</Tarjeta>)).toBe('<div class="pz-tarjeta">Hola</div>');
  });

  it('usa la superficie, la esquina y la sombra de las tarjetas de la app', () => {
    expect(regla('.pz-tarjeta')).toMatchObject({
      background: 'var(--surface)', 'border-radius': 'var(--radius)', 'box-shadow': 'var(--sh-2)', overflow: 'hidden',
    });
    expect(regla('.pz-tarjeta--con-relleno').padding).toBe('var(--sp-4)');
  });

  it('E14:S3 · la esquina es la de «.card» de la app, que mide 16 px', () => {
    // La regla de la app, tal como la tiene su hoja: una sola `.card`.
    const deLaApp = [...GLOBAL.matchAll(/(?:^|\n)\.card \{\n([^}]*)\}/g)].map((m) => m[1]!);
    expect(deLaApp).toHaveLength(1);
    const esquina = /border-radius: ([^;]+);/.exec(deLaApp[0]!)![1]!;
    expect(regla('.pz-tarjeta')['border-radius']).toBe(esquina);
    expect(esquina).toBe('var(--radius)');
    expect(GLOBAL.match(/\n  --radius: [^;]+;/g)).toEqual(['\n  --radius: 16px;']);
  });
});

describe('TarjetaDeMesa', () => {
  const mesa = (avance: number) => renderToStaticMarkup(
    <TarjetaDeMesa restaurante="La Docena" importe="$840" avance={avance}
      detalleDelAvance="Elegido $320 de $840" vencimiento="Vence en 5 h" onClick={nada} />,
  );

  it('es un solo botón que dice restaurante, importe, avance y vencimiento', () => {
    const html = mesa(38);
    expect(html.startsWith('<button type="button" class="pz-tarjeta pz-tarjeta-mesa">')).toBe(true);
    expect(html.match(/<button/g)).toHaveLength(1);
    for (const texto of ['La Docena', '$840', 'Elegido $320 de $840', 'Vence en 5 h']) expect(html).toContain(texto);
  });

  it('la barra es un adorno (el avance ya está escrito) y nunca se sale de 0 a 100', () => {
    expect(mesa(38)).toContain('<span class="pz-tarjeta-mesa-barra" aria-hidden="true"><span style="width:38%"></span></span>');
    expect(mesa(150)).toContain('style="width:100%"');
    expect(mesa(-3)).toContain('style="width:0%"');
  });

  it('el importe va en la letra de los importes, con cifras parejas', () => {
    expect(regla('.pz-tarjeta-mesa-importe')).toMatchObject({
      'font-family': 'var(--font-display)', 'font-variant-numeric': 'tabular-nums',
    });
    expect(regla('.pz-tarjeta-mesa-barra > span').background).toBe('var(--action-2)');
  });
});

describe('TarjetaDeViaje', () => {
  const viaje = renderToStaticMarkup(
    <TarjetaDeViaje nombre="Cancún 2026" inicial="C" balance="−$542" tono="deuda" alAbrir={nada}
      gasto={{ etiqueta: 'Gasto', nombre: 'Cargar un gasto a mano en Cancún 2026', alTocar: nada }} />,
  );

  it('tiene dos botones: abrir el viaje y cargar un gasto, que nombra al viaje', () => {
    expect(viaje.match(/<button type="button"/g)).toHaveLength(2);
    expect(viaje).toContain('aria-label="Cargar un gasto a mano en Cancún 2026"');
    expect(viaje).toContain('<span>Gasto</span>');
    // Los dos textos llegan de afuera; sin `gasto` (viaje cerrado) no hay segundo botón.
    const otro = renderToStaticMarkup(
      <TarjetaDeViaje nombre="Cancún 2026" inicial="C" balance="−$542" tono="deuda" alAbrir={nada}
        gasto={{ etiqueta: 'Expense', nombre: 'Add an expense to Cancún 2026', alTocar: nada }} />,
    );
    expect(otro).toContain('aria-label="Add an expense to Cancún 2026"');
    expect(otro).toContain('<span>Expense</span>');
    expect(otro).not.toMatch(/Gasto|Cargar/);
    const cerrado = renderToStaticMarkup(<TarjetaDeViaje nombre="Cancún 2026" inicial="C" balance="$0" tono="cero" alAbrir={nada} />);
    expect(cerrado.match(/<button type="button"/g)).toHaveLength(1);
  });

  it('el balance lleva el color de su signo', () => {
    expect(viaje).toContain('class="pz-tarjeta-viaje-balance pz-tarjeta-viaje-balance--deuda">−$542<');
    expect(regla('.pz-tarjeta-viaje-balance--deuda').color).toBe('var(--danger)');
    expect(regla('.pz-tarjeta-viaje-balance--a-favor').color).toBe('var(--success)');
    expect(regla('.pz-tarjeta-viaje-balance--cero').color).toBe('var(--text)');
  });

  it('sin acción de gasto (viaje cerrado) no dibuja el botón ni el divisor', () => {
    const cerrado = renderToStaticMarkup(
      <TarjetaDeViaje nombre="Oaxaca" inicial="O" balance="$0" tono="cero" alAbrir={nada} />,
    );
    expect(cerrado.match(/<button/g)).toHaveLength(1);
    expect(cerrado).not.toContain('pz-tarjeta-viaje-divisor');
  });
});

describe('Tarjeta · las variables', () => {
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
