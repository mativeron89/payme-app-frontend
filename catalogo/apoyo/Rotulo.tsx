import type { ComponentType } from 'react';

// El estado de cada variante va como rótulo, no como sección del menú.
// «Aprobado» sólo existe con una fila en `ratificadas.json`.
export type Estado = 'aprobado' | 'elegido' | 'propuesto';

const ROTULOS: Record<Estado, { texto: string; fondo: string; letra: string }> = {
  aprobado: { texto: 'Aprobado', fondo: '#dcfce7', letra: '#14532d' },
  elegido: { texto: 'Elegido el 25/12', fondo: '#e4f7f8', letra: '#0a5c60' },
  propuesto: { texto: 'Propuesto', fondo: '#f1f5f9', letra: '#334155' },
};

export const Rotulo = ({ estado, origen }: { estado: Estado; origen: string }) => (
  <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, lineHeight: 1.45, color: '#334155' }}>
    <span
      data-estado={estado}
      style={{
        display: 'inline-block', marginRight: 8, padding: '2px 10px', borderRadius: 999,
        background: ROTULOS[estado].fondo, color: ROTULOS[estado].letra, fontWeight: 700, whiteSpace: 'nowrap',
      }}
    >
      {ROTULOS[estado].texto}
    </span>
    {origen}
  </p>
);

// La grilla reúne variantes de distinto estado: cada celda lleva su rótulo y
// la página no lleva uno propio.
export const TODAS = 'Todas las variantes';

type Contexto = {
  title: string;
  name: string;
  parameters: { estado?: Estado; origen?: string; descripcion?: string; nota?: string };
};

// Arriba de cada historia de la librería: el componente, la variante, su
// estado y de dónde sale. La portada y lo que no declara estado van sin marco.
export const conRotulo = (Historia: ComponentType, { title, name, parameters }: Contexto) => {
  const { estado, origen, descripcion, nota } = parameters;
  if (!estado || !origen) return <Historia />;
  return (
    <main lang="es" style={{ maxWidth: 1080, margin: 'auto', padding: '28px 20px 64px' }}>
      <header style={{ display: 'grid', gap: 8, paddingBottom: 16, borderBottom: '1px solid #cbd5e1' }}>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>{title.split('/').pop()} · {name}</h1>
        {descripcion && <p style={{ fontFamily: 'var(--font-body)', fontSize: 15 }}>{descripcion}</p>}
        {name === TODAS ? <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#334155' }}>{origen}</p> : <Rotulo estado={estado} origen={origen} />}
        {nota && <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#334155' }}>{nota}</p>}
      </header>
      <div style={{ marginTop: 24 }}>
        <Historia />
      </div>
    </main>
  );
};
