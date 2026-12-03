import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { traducir } from '../i18n/idioma';
import { ordenDeLaHoja } from '../screens/repartoView';
import { SeleccionDelReparto } from './HojaDividirPlato';

const personas = ordenDeLaHoja(Array.from({ length: 50 }, (_, ordinal) => ({
  ordinal, initials: 'AM', mine: ordinal === 0,
})));

function selector(ordinales: number[], tope = 20) {
  return renderToStaticMarkup(<SeleccionDelReparto personas={personas} ordinales={ordinales} tope={tope}
    congelada={false} alternar={() => {}} />);
}

describe('Dividir un plato en partes iguales', () => {
  it.each([
    ['La confirmación venció. Revisa tu selección y toca «Asignar» de nuevo.',
      'The confirmation expired. Review your selection and tap Assign again.'],
    ['No pudimos verificar la confirmación de cierre. Revisa tu selección y toca «Asignar» de nuevo.',
      'We could not verify the closing confirmation. Review your selection and tap Assign again.'],
  ])('nombra el botón de la hoja en ambos idiomas: %s', (es, en) => {
    expect(traducir(es, 'es')).toBe(es);
    expect(traducir(es, 'en')).toBe(en);
  });

  it('mantiene el padrón entero, incluso con iniciales repetidas, y distingue a quien mira', () => {
    const html = selector([0]);
    expect(html).toMatch(/<div[^>]*tabindex="-1"[^>]*role="group"[^>]*aria-label="Personas de la mesa"/i);
    expect(html.match(/aria-pressed=/g)).toHaveLength(50);
    expect(html.match(/aria-label="AM"/g)).toHaveLength(49);
    expect(html).toContain('aria-label="Tú" aria-pressed="true"');
    expect(html).toContain('Elige al menos 2 personas.');
  });
  it.each([[2, '2 personas · ½ cada una'], [3, '3 personas · ⅓ cada una'], [4, '4 personas · ¼ cada una'],
    [5, '5 personas · partes iguales']] as const)('con %i comunica únicamente la fracción', (k, esperado) => {
    const html = selector(Array.from({ length: k }, (_, i) => i));
    expect(html).toContain(esperado);
    expect(html).not.toContain('$');
  });
  it('al alcanzar el máximo conserva todas las opciones y permite quitar las elegidas', () => {
    const html = selector([1, 2, 3, 4], 4);
    expect(html).toContain('Máximo 4 personas para este plato.');
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(46);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(4);
  });
});
