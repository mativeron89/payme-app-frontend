import type { ReactNode } from 'react';
import { type Estado, Rotulo } from './Rotulo';

// La grilla de «Todas las variantes»: cada celda, con su nombre, su estado y
// de dónde sale.
export const Variantes = ({ columna = 260, children }: { columna?: number; children: ReactNode }) => (
  <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${columna}px, 100%), 1fr))`, gap: 16 }}>
    {children}
  </div>
);

// Lo que le falta a un ancho para entrar: un margen negativo, hasta `tope`.
const sangrar = (ancho: number, tope: number) => `min(0px, max(-${tope}px, calc((100% - ${ancho}px) / 2)))`;

// Una muestra con el ancho real de un teléfono, rotulado. En una ventana más
// angosta ocupa los márgenes de la página y, si aun así no entra, se desplaza
// ella por dentro: la página nunca se corre de costado.
export const Telefono = ({ ancho, relleno = 0, sangria = 20, children }: {
  ancho: 375 | 320; relleno?: number | string; sangria?: number; children: ReactNode;
}) => (
  <figure style={{ display: 'grid', gap: 6, justifyItems: 'center', minWidth: 0, margin: 0, marginInline: sangrar(ancho, sangria) }}>
    <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
      <div data-telefono={ancho} style={{ boxSizing: 'border-box', width: ancho, padding: relleno, overflow: 'hidden', background: 'var(--bg)' }}>
        {children}
      </div>
    </div>
    <figcaption style={{ fontFamily: 'var(--font-body)', fontSize: 12, color: '#334155' }}>Teléfono de {ancho} px de ancho</figcaption>
  </figure>
);

// Con `telefono`, la muestra mide lo que un teléfono y la celda se ensancha
// hasta el borde de la ventana para que entre.
export const Variante = ({ nombre, estado, origen, nota, ancho, telefono, relleno, fondo = 'var(--bg)', children }: {
  nombre: string; estado: Estado; origen: string; nota?: string; ancho?: number; telefono?: 375 | 320; relleno?: number | string;
  fondo?: string; children: ReactNode;
}) => {
  const alCostado = telefono ? 14 : 0;
  return (
    <section
      style={{
        display: 'grid', gap: 10, alignContent: 'start', minWidth: 0, padding: telefono ? '14px 0' : 14,
        marginInline: telefono ? sangrar(telefono + 2, 20) : undefined, border: '1px solid #cbd5e1', borderRadius: 14, background: '#fff',
      }}
    >
      <h2 style={{ paddingInline: alCostado, fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 700 }}>{nombre}</h2>
      {telefono ? <Telefono ancho={telefono} relleno={relleno} sangria={0}>{children}</Telefono> : (
        <div
          style={{
            display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'center', minHeight: 84,
            width: ancho, maxWidth: '100%', padding: 14, borderRadius: 10, background: fondo, boxSizing: 'border-box',
          }}
        >
          {children}
        </div>
      )}
      <div style={{ display: 'grid', gap: 10, paddingInline: alCostado }}>
        <Rotulo estado={estado} origen={origen} />
        {nota && <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: '#334155' }}>{nota}</p>}
      </div>
    </section>
  );
};
