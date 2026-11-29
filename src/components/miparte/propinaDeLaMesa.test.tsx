import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ShareTotals, TipSetting } from '../../api/miParte';
import type { EstadoDePropina } from '../../api/propinaDeLaMesa';
import { PropinaDeLaMesa } from '../PropinaDeLaMesa';

/**
 * C318 · D1015 · D360-3 · el selector de la propina de la MESA (la fija el
 * organizador y la ven todos los de la mesa). Muestra lo que guardó el dueño:
 * «Sin fijar» (ninguna marcada), 0 %, 10 % o un monto propio. El 10 % inicial
 * NO lo pone el front: es del backend (owner-first). Sin el monto de toda la
 * mesa debajo de las pastillas (D360-3) y sin «Nadie más en la mesa verá tu
 * porcentaje.», que acá sería falso.
 */

const QUIETO: EstadoDePropina = { fase: 'quieta' };
const TOTALES: ShareTotals = {
  items_cents: 84000, discounts_cents: 5000, service_cents: 0, tax_added_cents: 0,
  adjustments_cents: -5000, tip_basis_cents: 79000, tip_cents: 7900, total_cents: 86900,
  adjustments_omitted: false, adjustments_omitted_reason: null,
};

function dibujar(guardada: TipSetting | null): string {
  return renderToStaticMarkup(
    <PropinaDeLaMesa
      guardada={guardada}
      totales={TOTALES}
      estado={QUIETO}
      onElegir={() => undefined}
      onReintentar={() => undefined}
    />,
  );
}

/** Las pastillas con su texto y su `aria-pressed`, en orden. */
function pastillas(html: string): Array<[string, boolean]> {
  return [...html.matchAll(/<button[^>]*class="propina-mesa-pill[^"]*"[^>]*aria-pressed="(true|false)"[^>]*>([^<]*)<\/button>/g)]
    .map((m) => [m[2]!, m[1] === 'true']);
}

describe('C318 · las pastillas reflejan el valor del servidor', () => {
  it('🔴 «Sin fijar» (null): seis opciones y ninguna marcada', () => {
    expect(pastillas(dibujar(null))).toEqual([
      ['0%', false], ['5%', false], ['10%', false], ['15%', false], ['20%', false], ['Monto en pesos', false],
    ]);
  });

  it('🔴 0 %: sólo el 0 % marcado (es una opción de primera clase)', () => {
    expect(pastillas(dibujar({ tip_bps: 0 })).filter(([, on]) => on)).toEqual([['0%', true]]);
  });

  it('🔴 10 % del servidor: sólo el 10 % marcado', () => {
    expect(pastillas(dibujar({ tip_bps: 1000 })).filter(([, on]) => on)).toEqual([['10%', true]]);
  });

  it('🔴 monto propio: «Monto en pesos» marcado y el campo con el monto', () => {
    const html = dibujar({ tip_cents: 15050 });
    expect(pastillas(html).filter(([, on]) => on)).toEqual([['Monto en pesos', true]]);
    expect(html).toMatch(/<input[^>]*value="150.50"/);
  });

  it('🔴 el 0 % lleva la misma clase que las demás: mismo tamaño, sin estado propio', () => {
    const clases = [...dibujar(null).matchAll(/<button[^>]*class="(propina-mesa-pill[^"]*)"[^>]*>(\d+)%<\/button>/g)]
      .map((m) => m[1]);
    expect(clases).toEqual(Array(5).fill('propina-mesa-pill'));
  });
});

describe('C318 · lo que el selector NO muestra', () => {
  it('🔴 ningún importe debajo de las pastillas ni de otra persona (D360-3), con cualquier valor', () => {
    for (const valor of [null, { tip_bps: 0 }, { tip_bps: 1000 }, { tip_bps: 2000 }] as const) {
      const html = dibujar(valor);
      // Sin cargo por servicio en esta mesa: no hay ningún «$» en el selector.
      expect(html, JSON.stringify(valor)).not.toContain('$');
      expect(html).not.toContain('$79');
    }
  });

  it('🔴 sin la línea «Nadie más en la mesa…» del porcentaje: la propina de la mesa la ven todos', () => {
    expect(dibujar({ tip_bps: 1000 })).not.toContain('Nadie más');
    expect(readFileSync(new URL('../PropinaDeLaMesa.tsx', import.meta.url), 'utf8')).not.toContain('Nadie más');
  });

  it('🔴 el selector no se pre-marca solo: sin 10 % fijo en el componente (el inicial es del backend)', () => {
    const fuente = readFileSync(new URL('../PropinaDeLaMesa.tsx', import.meta.url), 'utf8');
    expect(fuente).not.toMatch(/settingDePreset\(10\)|tip_bps:\s*1000/);
  });
});

describe('C318 · los estilos de la tanda cargan con el selector', () => {
  it('🔴 PropinaDeLaMesa y HojaDeLaMesa importan ux-miparte.css', () => {
    for (const archivo of ['../PropinaDeLaMesa.tsx', '../HojaDeLaMesa.tsx']) {
      expect(readFileSync(new URL(archivo, import.meta.url), 'utf8'), archivo).toContain("import '../styles/ux-miparte.css';");
    }
  });
});
