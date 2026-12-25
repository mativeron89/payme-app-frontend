import { colorDePersona } from './Avatar';
import './fichas-de-iniciales.css';

/** Una persona de la mesa, sólo con iniciales: nunca su nombre completo ni lo que paga (D628). */
export interface FichaDePersona {
  /** De una a dos letras, «?», o el «Tú» ya traducido de quien mira. */
  readonly iniciales: string;
  /** Orden de llegada a la mesa, desde 0: le da su color y distingue iniciales repetidas (D1081). */
  readonly orden: number;
  /** La ficha de quien mira: con borde y sin relleno (D1056). */
  readonly tu?: boolean;
  /** En la lista de la mesa, lo que va al lado: «Ya eligió», «Falta elegir». */
  readonly estado?: string;
  /** En la lista de la mesa, cómo se lee entera: «LP, Ya eligió». */
  readonly nombre?: string;
}

/**
 * Fichas de iniciales (initials chips): quién eligió un plato o quién está en la
 * mesa.
 *
 * Debajo de un plato son sólo dibujo, pisadas una sobre otra: lo que se lee es
 * el texto de al lado. Cuando alguna persona trae `estado` es la lista de la
 * mesa: van separadas, pasan de renglón y cada una se lee con su nombre.
 *
 * Los colores son los de `Avatar`, la misma paleta de la app.
 */
export function FichasDeIniciales({
  personas,
  faltan = 0,
  resto = 0,
  nombreDelResto,
}: {
  readonly personas: readonly FichaDePersona[];
  /** Lugares de la mesa que todavía nadie ocupó: van con «?». */
  readonly faltan?: number;
  /** Personas que no entran en el renglón: «+N». */
  readonly resto?: number;
  /** Cómo se lee «+N» en la lista de la mesa: «y 4 más». */
  readonly nombreDelResto?: string;
}) {
  if (personas.length === 0 && faltan === 0 && resto === 0) return null;
  const deLaMesa = personas.some((p) => p.estado !== undefined);
  const ficha = (p: FichaDePersona, clave: number | undefined) => (p.tu
    ? <span key={clave} className="pz-ficha pz-ficha--tu">{p.iniciales}</span>
    : <span key={clave} className="pz-ficha" style={{ background: colorDePersona(p.orden) }}>{p.iniciales}</span>);
  return (
    <span className={deLaMesa ? 'pz-fichas pz-fichas--mesa' : 'pz-fichas'} aria-hidden={deLaMesa ? undefined : true}>
      {personas.map((p) => (deLaMesa ? (
        <span key={p.orden} className="pz-fichas-persona" role="img" aria-label={p.nombre ?? p.iniciales}>
          {ficha(p, undefined)}
          {p.estado && <span>{p.estado}</span>}
        </span>
      ) : ficha(p, p.orden)))}
      {Array.from({ length: faltan }, (_, i) => (
        <span key={`falta-${i}`} className="pz-ficha pz-ficha--falta" aria-hidden={deLaMesa || undefined}>?</span>
      ))}
      {resto > 0 && (
        <span className="pz-ficha pz-ficha--mas" role={deLaMesa ? 'img' : undefined} aria-label={deLaMesa ? nombreDelResto : undefined}>
          +{resto}
        </span>
      )}
    </span>
  );
}
