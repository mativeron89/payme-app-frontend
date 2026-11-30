import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { traducir } from '../i18n/idioma';
import { colorDeFicha } from '../screens/quienEligioView';
import { FichasDeIniciales } from './FichasDeIniciales';

/** D622 · D628 · AF-4 · las fichas de iniciales: decorativas (el texto de al lado dice quién), color por orden de llegada. */
const t = (s: string, ...a: unknown[]): string => s.replace(/\{(\d+)\}/g, (_, i) => String(a[Number(i)]));
const f = (ordinal: number, initials: string, mine = false) => ({ ordinal, initials, mine });

describe('FichasDeIniciales', () => {
  it('🔴 oculta al lector de pantalla: el significado lo lleva el texto', () => {
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={[f(1, 'AM')]} resto={0} t={t} />);
    expect(html).toMatch(/^<span class="qc-fichas" aria-hidden="true">/);
  });

  it('🔴 cada ficha con sus iniciales y el color de su orden de llegada', () => {
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={[f(1, 'AM'), f(2, 'LP')]} resto={0} t={t} />);
    expect(html).toContain(`style="background:${colorDeFicha(1)}">AM</span>`);
    expect(html).toContain(`style="background:${colorDeFicha(2)}">LP</span>`);
    expect(html).not.toContain('+');
  });

  it('🔴 quien mira es «Tú» con borde, nunca sus iniciales', () => {
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={[f(0, 'MV', true), f(1, 'AM')]} resto={0} t={t} />);
    expect(html).toContain('<span class="qc-ficha qc-ficha--tu">Tú</span>');
    expect(html).not.toContain('MV');
  });

  it('«+N» con el resto y un «?» punteado por cada esperado que falta', () => {
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={[f(0, 'MV', true)]} faltan={2} resto={4} t={t} />);
    expect(html.match(/qc-ficha--falta/g)).toHaveLength(2);
    expect(html).toContain('<span class="qc-ficha qc-ficha--mas">+4</span>');
  });

  it('muestra «Tú», las iniciales ajenas y el estado recibido, también para el lector', () => {
    const visibles = [
      { ...f(0, 'MV', true), selection_status: 'con_seleccion' as const },
      { ...f(1, 'AM'), selection_status: 'sin_seleccion' as const },
      { ...f(2, 'LP'), selection_status: null },
    ];
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={visibles} resto={0} t={t} />);
    for (const etiqueta of ['Tú, Ya elegiste', 'AM, Falta elegir', 'LP']) {
      expect(html).toContain(`aria-label="${etiqueta}"`);
    }
    expect(html.replace(/<[^>]*>/g, '')).toBe('TúYa elegisteAMFalta elegirLP');
    expect(html).not.toMatch(/\$|MXN|amount|cents|monto/i);
  });

  it.each([
    ['con_seleccion', 'Tú, Ya elegiste', 'TúYa elegiste'],
    ['sin_seleccion', 'Tú, Te falta elegir', 'TúTe falta elegir'],
    [null, 'Tú', 'Tú'],
  ] as const)('la ficha propia tiene borde y texto en segunda persona con %s', (selection_status, etiqueta, texto) => {
    const propia = { ...f(0, 'MV', true), selection_status };
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={[propia]} resto={0} t={t} />);
    expect(html).toContain('<span class="qc-ficha qc-ficha--tu">Tú</span>');
    expect(html).toContain(`aria-label="${etiqueta}"`);
    expect(html.replace(/<[^>]*>/g, '')).toBe(texto);
  });

  it('EN · traduce los dos estados propios', () => {
    const en = (s: string, ...args: unknown[]) => traducir(s, 'en', ...args);
    for (const [estado, esperado] of [
      ['con_seleccion', 'You picked'],
      ['sin_seleccion', "You haven't picked yet"],
    ] as const) {
      const propia = { ...f(0, 'MV', true), selection_status: estado };
      const html = renderToStaticMarkup(<FichasDeIniciales visibles={[propia]} resto={0} t={en} />);
      expect(html.replaceAll('&#x27;', "'")).toContain(`aria-label="You, ${esperado}"`);
    }
  });

  it('anuncia el conteo adicional de la lista de miembros', () => {
    const lista = Array.from({ length: 12 }, (_, i) => ({ ...f(i, 'AM'), selection_status: null }));
    const html = renderToStaticMarkup(<FichasDeIniciales visibles={lista} resto={2} t={t} />);
    expect(html).toContain('role="img" aria-label="y 2 más">+2</span>');
    expect(html).not.toContain('aria-hidden="true"');
  });

  it('sin nada que dibujar, nada', () => {
    expect(renderToStaticMarkup(<FichasDeIniciales visibles={[]} resto={0} t={t} />)).toBe('');
  });
});
