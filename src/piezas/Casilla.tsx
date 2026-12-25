import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import './casilla.css';

/**
 * Casilla (Checkbox). Propuesta: ninguna pantalla la usa todavía.
 *
 * Sale de la casilla cuadrada llena de Notas (inventario 11.3, D290). La app
 * tiene otras dos casillas cuadradas: la del navegador (11.1) y la de borde
 * turquesa de «¿Quién pagó?» (11.2).
 *
 * Por dentro es una casilla real: el teclado, el lector de pantalla y los
 * formularios la tratan como tal. La caja de 22 px es sólo el dibujo.
 * La app no usa el estado intermedio, así que la pieza no lo dibuja.
 *
 * `GrupoDeCasillas` junta varias bajo una pregunta, que se lee al entrar al
 * grupo, y puede llevar un error del conjunto.
 */
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className' | 'children'> & {
  /** El texto de la casilla. Puede traer un `EnlaceDeCasilla`. */
  children: ReactNode;
  /** Renglón gris debajo del texto: qué implica marcarla. */
  descripcion?: ReactNode;
  /** Mensaje de error: se muestra debajo y se lee junto con la casilla. */
  error?: string;
};

/** Un enlace dentro del texto de la casilla, como los Términos de Uso. */
export function EnlaceDeCasilla({ href, children }: { href: string; children: ReactNode }) {
  return <a className="pz-casilla__enlace" href={href}>{children}</a>;
}

export function Casilla({ children, descripcion, error, ...resto }: Props) {
  const idDelError = useId();
  return (
    <div className={error ? 'pz-casilla pz-casilla--error' : 'pz-casilla'}>
      <label className="pz-casilla__fila">
        <input
          {...resto}
          type="checkbox"
          className="pz-casilla__control"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? idDelError : undefined}
        />
        <span className="pz-casilla__caja" aria-hidden="true">
          <Icon name="check" size={14} />
        </span>
        <span className="pz-casilla__texto">
          {children}
          {descripcion && <span className="pz-casilla__descripcion">{descripcion}</span>}
        </span>
      </label>
      {error && <p className="pz-casilla__error" id={idDelError}>{error}</p>}
    </div>
  );
}

type PropsDeGrupo = {
  /** La pregunta del grupo. */
  leyenda: string;
  /** La pregunta se lee pero no se ve (cuando ya está escrita arriba). */
  leyendaOculta?: boolean;
  /** Mensaje de error del conjunto: va debajo y se lee junto con el grupo. */
  error?: string;
  children: ReactNode;
};

export function GrupoDeCasillas({ leyenda, leyendaOculta = false, error, children }: PropsDeGrupo) {
  const idDelError = useId();
  return (
    <fieldset className={error ? 'pz-casillas pz-casillas--error' : 'pz-casillas'} aria-describedby={error ? idDelError : undefined}>
      <legend className={leyendaOculta ? 'pz-casillas__leyenda pz-casillas__leyenda--oculta' : 'pz-casillas__leyenda'}>{leyenda}</legend>
      {children}
      {error && <p className="pz-casillas__error" id={idDelError}>{error}</p>}
    </fieldset>
  );
}
