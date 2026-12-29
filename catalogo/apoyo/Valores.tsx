import type { ReactNode } from 'react';

// Lo que muestran las páginas de Fundamentos: cada valor se lee de los estilos
// de la app en el momento de mostrarlo, con el nombre de su variable.
export const leer = (variable: string) => getComputedStyle(document.documentElement).getPropertyValue(variable).trim();

// Cuántas reglas de los estilos de la app usan cada variable. Se cuenta una
// sola vez, sin las piezas de la librería (las clases `pz-`), que la app no usa.
let usos: Map<string, number> | undefined;
function contar(reglas: CSSRuleList, cuenta: Map<string, number>) {
  for (const regla of Array.from(reglas)) {
    if (regla instanceof CSSStyleRule) {
      if (regla.selectorText.includes('.pz-')) continue;
      for (const variable of new Set(Array.from(regla.style.cssText.matchAll(/var\((--[\w-]+)/g), m => m[1]!))) {
        cuenta.set(variable, (cuenta.get(variable) ?? 0) + 1);
      }
    } else if ('cssRules' in regla) {
      contar((regla as CSSGroupingRule).cssRules, cuenta);
    }
  }
}
export function reglasQueUsan(variable: string): number {
  if (!usos) {
    usos = new Map();
    for (const hoja of Array.from(document.styleSheets)) {
      try {
        contar(hoja.cssRules, usos);
      } catch {
        continue;
      }
    }
  }
  return usos.get(variable) ?? 0;
}

const texto = { fontFamily: 'var(--font-body)', fontSize: 14, lineHeight: 1.45, color: 'var(--text)' } as const;
const apoyo = { color: '#334155' } as const;

export const Grupo = ({ titulo, children }: { titulo?: string; children: ReactNode }) => (
  <section style={{ display: 'grid', gap: 10, marginBottom: 28 }}>
    {titulo && <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 700 }}>{titulo}</h2>}
    {children}
  </section>
);

// Un valor: su muestra, cuánto vale, cómo se llama en los estilos de la app,
// cuántas reglas lo usan y dónde se ve. Con `valor=""` el nombre ya dice la medida.
export const Valor = ({ muestra, nombre, valor, variables = [], donde, nota, ancho = 96 }: {
  muestra: ReactNode; nombre: string; valor?: string; variables?: string[]; donde?: string; nota?: string; ancho?: number;
}) => (
  <div
    style={{
      display: 'grid', gridTemplateColumns: `${ancho}px minmax(0, 1fr)`, gap: 16, alignItems: 'center', padding: '12px 14px',
      border: '1px solid #cbd5e1', borderRadius: 14, background: '#fff',
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }}>{muestra}</div>
    <div style={texto}>
      <b>{nombre}</b>
      {valor !== '' && <>{' · '}<span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{valor ?? leer(variables[0] ?? '')}</span></>}
      <br />
      {variables.length > 0
        ? variables.map(v => v + ' (' + reglasQueUsan(v) + (reglasQueUsan(v) === 1 ? ' regla la usa)' : ' reglas la usan)')).join(' · ')
        : 'Sin variable: está escrito a mano en los estilos.'}
      {donde && <><br /><span style={apoyo}>Dónde se ve: {donde}</span></>}
      {nota && <><br /><span style={apoyo}>{nota}</span></>}
    </div>
  </div>
);
