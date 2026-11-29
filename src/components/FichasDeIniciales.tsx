import type { FichaConSeleccion, FichaDeMiembro } from '../api/miembros';
import { colorDeFicha } from '../screens/quienEligioView';

function esFichaConSeleccion(ficha: FichaDeMiembro | FichaConSeleccion): ficha is FichaConSeleccion {
  return 'selection_status' in ficha;
}

/**
 * D622 · mejoras 2 y 3 · D628 · las fichas redondas de iniciales. Por plato son
 * decorativas. En la lista de la mesa cada inicial tiene su etiqueta accesible
 * con el estado disponible (D1037–D1038).
 * - En un plato quien mira es «Tú». En la lista lleva sus iniciales.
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
          const estado = f.selection_status === null ? null
            : f.selection_status === 'con_seleccion' ? t('Ya eligió') : t('Falta elegir');
          return (
            <span key={f.ordinal} className="qc-miembro" role="img" aria-label={estado ? `${f.initials}, ${estado}` : f.initials}>
              <span className={f.mine ? 'qc-ficha qc-ficha--tu' : 'qc-ficha'} style={f.mine ? undefined : { background: colorDeFicha(f.ordinal) }}>{f.initials}</span>
              {estado && <span>{estado}</span>}
            </span>
          );
        }
        return f.mine
          ? <span key={f.ordinal} className="qc-ficha qc-ficha--tu">{t('Tú')}</span>
          : <span key={f.ordinal} className="qc-ficha" style={{ background: colorDeFicha(f.ordinal) }}>{f.initials}</span>;
      })}
      {Array.from({ length: faltan }, (_, i) => <span key={`falta-${i}`} className="qc-ficha qc-ficha--falta" aria-hidden={listaDeMesa || undefined}>?</span>)}
      {resto > 0 && <span className="qc-ficha qc-ficha--mas" aria-hidden={listaDeMesa || undefined}>+{resto}</span>}
    </span>
  );
}
