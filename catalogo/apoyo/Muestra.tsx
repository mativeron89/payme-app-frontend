import type { ReactNode } from 'react';
export const Familia = ({ titulo, nota, elegida, children }: { titulo: string; nota?: string; elegida?: string; children: ReactNode }) => (
  <main lang="es" style={{ maxWidth: 880, margin: 'auto', padding: '32px 20px 64px' }}>
    <h1 style={{ fontSize: 24, fontWeight: 800 }}>{titulo}</h1>
    {nota && <p style={{ marginTop: 6, fontFamily: 'var(--font-body)' }}>{nota}</p>}
    {elegida && (
      <p style={{ marginTop: 10, fontFamily: 'var(--font-body)', fontWeight: 700 }}>
        Mati ya eligió para esta familia: mira {elegida} en la sección «1 · Elegido por Mati».
      </p>
    )}
    <div style={{ display: 'grid', gap: 20, marginTop: 24 }}>{children}</div>
  </main>
);
export const Muestra = ({ n, nombre, donde, decision, ancho = 390, fondo, children }: {
  n: number; nombre: string; donde?: string; decision?: string; ancho?: number; fondo?: string; children: ReactNode;
}) => (
  <section style={{ borderTop: '1px solid #cbd5e1', paddingTop: 12 }}>
    <p style={{ fontFamily: 'var(--font-body)', fontSize: 14 }}>
      <b>{n} · {nombre}</b>{donde ? ' · ' + donde : ''}{decision ? ' · ' + decision : ''}
    </p>
    <div style={{ width: ancho, maxWidth: '100%', marginTop: 10, padding: 12, borderRadius: 12, background: fondo }}>{children}</div>
  </section>
);
