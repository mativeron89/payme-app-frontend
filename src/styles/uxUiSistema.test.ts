import { describe, expect, it } from 'vitest';
import main from '../main.tsx?raw';
import css from './ux-ui-sistema.css?raw';

const reglas = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, lista, cuerpo]) => ({
  selectores: lista!.trim().split(/\s*,\s*/),
  propiedades: cuerpo!.trim().split(/;\s*/).filter(Boolean),
}));

function selectoresDe(declaracion: string) {
  return reglas.filter(r => r.propiedades.includes(declaracion)).flatMap(r => r.selectores).sort();
}

describe('D1054 · estilos del sistema', () => {
  it('carga los ajustes después de la base', () => {
    const privada = main.slice(main.indexOf('async function arrancarPrivada'), main.indexOf('function montarSuperficiePublica'));
    expect(privada).toMatch(/await Promise\.all\(\[[^\]]*import\('\.\/styles\/ux-ui-sistema\.css'\)\s*,?\s*\]\)/);
  });

  it('conserva las fuentes y limita las cifras tabulares a las dos frases con importe', () => {
    expect(selectoresDe('font-variant-numeric: tabular-nums')).toEqual(['.est-mes > span', '.estado-mesa-titular']);
    expect(css).not.toMatch(/\bfont(?:-family)?\s*:/);
  });

  it('balancea títulos y mejora el corte de los dos párrafos indicados', () => {
    expect(selectoresDe('text-wrap: balance')).toEqual([
      'h1', 'h2', 'h3', '.title-card-title', '.sheet-title', '.state-unknown-title', '.state-error-title',
      '.mesa-empty-title', '.aviso-empty-titulo', '.hoja-de-decision h2',
    ].sort());
    expect(selectoresDe('text-wrap: pretty')).toEqual(['.hoja-de-decision p', '.state-error-body']);
  });

  it('limita la extensión invisible a cinco controles y el alto mínimo al campo de búsqueda', () => {
    expect(selectoresDe("content: ''")).toEqual([
      '.btab::after', '.profile-name-edit::after', '.lang-btn::after', '.shortfall-disclosure-toggle::after', '.btn-sm::after',
    ].sort());
    expect(reglas.filter(r => r.propiedades.some(p => p.startsWith('min-height:'))).flatMap(r => r.selectores))
      .toEqual(['.social-search-input', '.hoja-de-la-mesa input.social-search-input']);
  });
});
