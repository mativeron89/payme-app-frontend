import type { FichaConSeleccion, FichaDeMiembro } from '../api/miembros';
import { colorDeFicha } from '../screens/quienEligioView';

function esFichaConSeleccion(ficha: FichaDeMiembro | FichaConSeleccion): ficha is FichaConSeleccion {
  return 'selection_status' in ficha;
}

function textoDeSeleccion(ficha: FichaConSeleccion, t: (s: string) => string): string | null {
  switch (ficha.selection_status) {
    case 'con_seleccion': return ficha.mine ? t('Ya elegiste') : t('Ya eligió');
    case 'sin_seleccion': return ficha.mine ? t('Te falta elegir') : t('Falta elegir');
    case null: return null;
  }
}

/**
 * D622 · mejoras 2 y 3 · D628 · las fichas redondas de iniciales. Por plato son
 * decorativas. En la lista de la mesa cada inicial tiene su etiqueta accesible
 * con el estado disponible (D1037–D1038).
 * - Quien mira se reconoce por «Tú» y el borde, también en la lista.
 * - `faltan`: un «?» de borde punteado por cada esperado que todavía no se sumó.
 * - `resto`: «+N» con los que no entran.
 */
export function FichasDeIniciales({ visibles, faltan = 0, resto, t }: {
  visibles: readonly (FichaDeMiembro | FichaConSeleccion)[];
  faltan?: number;
  resto: number;
  t: (s: string, ...a: unknown[]) => string;
}) {
  if (visibles.length === 0 && faltan === 0 && resto === 0) return null;
  const listaDeMesa = visibles.some(esFichaConSeleccion);
  return (
    <span className={listaDeMesa ? 'qc-fichas qc-fichas--mesa' : 'qc-fichas'} aria-hidden={listaDeMesa ? undefined : true}>
      {visibles.map((f) => {
        if (esFichaConSeleccion(f)) {
          const nombre = f.mine ? t('Tú') : f.initials;
          const estado = textoDeSeleccion(f, t);
          return (
            <span key={f.ordinal} className="qc-miembro" role="img" aria-label={estado ? `${nombre}, ${estado}` : nombre}>
              <span className={f.mine ? 'qc-ficha qc-ficha--tu' : 'qc-ficha'} style={f.mine ? undefined : { background: colorDeFicha(f.ordinal) }}>{nombre}</span>
              {estado && <span>{estado}</span>}
            </span>
          );
        }
        return f.mine
          ? <span key={f.ordinal} className="qc-ficha qc-ficha--tu">{t('Tú')}</span>
          : <span key={f.ordinal} className="qc-ficha" style={{ background: colorDeFicha(f.ordinal) }}>{f.initials}</span>;
      })}
      {Array.from({ length: faltan }, (_, i) => <span key={`falta-${i}`} className="qc-ficha qc-ficha--falta" aria-hidden={listaDeMesa || undefined}>?</span>)}
      {resto > 0 && (
        <span className="qc-ficha qc-ficha--mas" role={listaDeMesa ? 'img' : undefined}
          aria-label={listaDeMesa ? t('y {0} más', resto) : undefined}>+{resto}</span>
      )}
    </span>
  );
}
