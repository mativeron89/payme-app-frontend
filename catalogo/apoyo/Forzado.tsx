import { type ReactNode, useLayoutEffect } from 'react';

// Presionado y foco dependen del dedo o del teclado. Para mirarlos quietos, el
// catálogo copia las reglas `:active` y `:focus-visible` de las piezas (las
// clases `pz-`) a una clase propia, sin que la pieza sepa nada del catálogo.
const FORZADOS = {
  presionado: { pseudo: ':active', clase: 'cat-presionado' },
  foco: { pseudo: ':focus-visible', clase: 'cat-foco' },
} as const;

// Cada página trae la hoja de su pieza al abrirse: la copia se rehace cuando
// cambia la cantidad de hojas cargadas, no una sola vez.
let hoja: CSSStyleSheet | undefined;
let vistas = -1;
function copiarReglas() {
  if (vistas === document.styleSheets.length) return;
  vistas = document.styleSheets.length;
  const copias: string[] = [];
  for (const origen of Array.from(document.styleSheets)) {
    let reglas: CSSRule[];
    try {
      reglas = Array.from(origen.cssRules);
    } catch {
      continue;
    }
    for (const regla of reglas) {
      if (!(regla instanceof CSSStyleRule) || !regla.selectorText.includes('.pz-')) continue;
      for (const { pseudo, clase } of Object.values(FORZADOS)) {
        const selectores = regla.selectorText.split(/,(?![^(]*\))/).filter(s => s.includes(pseudo));
        if (!selectores.length) continue;
        const selector = selectores.map(s => '.' + clase + ' ' + s.trim().split(pseudo).join('')).join(', ');
        copias.push(selector + ' { ' + regla.style.cssText + ' }');
      }
    }
  }
  if (!hoja) {
    hoja = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoja];
  }
  hoja.replaceSync(copias.join('\n'));
}

export function Forzado({ estado, children }: { estado: keyof typeof FORZADOS; children: ReactNode }) {
  useLayoutEffect(copiarReglas, []);
  return <div className={FORZADOS[estado].clase} style={{ display: 'contents' }}>{children}</div>;
}
