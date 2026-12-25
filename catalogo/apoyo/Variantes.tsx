import type { ReactNode } from 'react';
import { type Estado, Rotulo } from './Rotulo';

// La grilla de «Todas las variantes»: cada celda, con su nombre, su estado y
// de dónde sale.
export const Variantes = ({ columna = 260, children }: { columna?: number; children: ReactNode }) => (
  <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${columna}px, 100%), 1fr))`, gap: 16 }}>
    {children}
  </div>
);

export const Variante = ({ nombre, estado, origen, nota, ancho, fondo = 'var(--bg)', children }: {
  nombre: string; estado: Estado; origen: string; nota?: string; ancho?: number; fondo?: string; children: ReactNode;
}) => (
  <section style={{ display: 'grid', gap: 10, alignContent: 'start', padding: 14, border: '1px solid #cbd5e1', borderRadius: 14, background: '#fff' }}>
    <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 700 }}>{nombre}</h2>
    <div
      style={{
        display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'center', minHeight: 84,
        width: ancho, maxWidth: '100%', padding: 14, borderRadius: 10, background: fondo, boxSizing: 'border-box',
      }}
    >
      {children}
    </div>
    <Rotulo estado={estado} origen={origen} />
    {nota && <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#334155' }}>{nota}</p>}
  </section>
);
