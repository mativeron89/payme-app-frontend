import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Icon } from '../components/Icon';
import './campo.css';

/**
 * Campo (Input). Propuesta: ninguna pantalla lo usa todavía.
 *
 * Sale del campo de Entrar y Crea tu cuenta (inventario 10.1, el más usado):
 * 48 px de alto, esquina 12, borde gris fuerte de 1 px y etiqueta arriba. El
 * otro campo de formulario de la app (10.2) lleva borde de 1.5 y esquina 10.
 *
 * Cuatro piezas con la misma etiqueta, ayuda y error:
 *   `Campo`          texto, importe, buscador, fecha, hora, contraseña y
 *                    usuario con «@»
 *   `CampoSelector`  la lista desplegable del teléfono
 *   `CampoArea`      texto de varios renglones
 *   `CampoDeCodigo`  un código dibujado en casilleros
 *
 * El importe es texto con teclado de números: lo que se escribe se pasa a
 * centavos enteros fuera de la pieza. Aquí no hay cuentas.
 */
type Comun = {
  /** El nombre del campo. Siempre existe, aunque no se vea (buscador). */
  etiqueta: string;
  /** Renglón gris debajo: qué se espera. */
  ayuda?: ReactNode;
  /** Mensaje de error: marca el campo y se lee junto con él. */
  error?: string;
};

type Marco = Comun & {
  id: string;
  etiquetaOculta?: boolean;
  children: ReactNode;
};

function MarcoDeCampo({ id, etiqueta, etiquetaOculta = false, ayuda, error, children }: Marco) {
  return (
    <div className={error ? 'pz-campo pz-campo--error' : 'pz-campo'}>
      <label className={etiquetaOculta ? 'pz-campo__etiqueta pz-campo__etiqueta--oculta' : 'pz-campo__etiqueta'} htmlFor={id}>
        {etiqueta}
      </label>
      {children}
      {ayuda && <p className="pz-campo__ayuda" id={`${id}-ayuda`}>{ayuda}</p>}
      {error && <p className="pz-campo__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/**
 * Lo que el lector de pantalla lee junto con el campo: la ayuda y el error de
 * la pieza, siempre, y después lo que le sume quien la usa.
 */
function descritoPor(id: string, ayuda: ReactNode, error: string | undefined, sumado?: string): string | undefined {
  const ids = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null, sumado || null].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

export type TipoDeCampo = 'texto' | 'importe' | 'buscador' | 'fecha' | 'hora' | 'contrasena' | 'arroba';

/** El tipo del navegador que muestra puntos en lugar de letras. */
const CON_PUNTOS = 'password';

const TIPO_DEL_CONTROL: Record<TipoDeCampo, string> = {
  texto: 'text',
  importe: 'text',
  buscador: 'search',
  fecha: 'date',
  hora: 'time',
  contrasena: CON_PUNTOS,
  arroba: 'text',
};

/** Un usuario no lleva mayúsculas ni corrector. Quien usa la pieza puede pisarlo. */
const SIN_CORRECTOR = { autoCapitalize: 'none', autoCorrect: 'off', autoComplete: 'off', spellCheck: false } as const;

/** Los nombres del botón del ojo, ya traducidos, y cómo empieza. */
export type OjoDeContrasena = { mostrar: string; ocultar: string; aLaVista?: boolean };

type PropsDeCampo = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'children'> & Comun & {
  tipo?: TipoDeCampo;
  /** La etiqueta se lee pero no se ve, cuando lo de al lado ya dice qué es. El buscador la oculta siempre. */
  etiquetaOculta?: boolean;
  /** Sólo en `buscador`: con caja de borde pálido, como el de Crear viaje. */
  conBorde?: boolean;
  /** Sólo en `contrasena`: suma el botón que la deja ver. Sin esto no hay botón. */
  ojo?: OjoDeContrasena;
};

export function Campo({ etiqueta, etiquetaOculta = false, ayuda, error, tipo = 'texto', conBorde = false, ojo, type, id: idDado, 'aria-invalid': invalidoDado, 'aria-describedby': descritoDado, ...resto }: PropsDeCampo) {
  const idPropio = useId();
  const id = idDado ?? idPropio;
  const [aLaVista, setALaVista] = useState(ojo?.aLaVista ?? false);
  const conOjo = tipo === 'contrasena' && ojo !== undefined;
  const control = (
    <input
      type={type ?? (conOjo && aLaVista ? 'text' : TIPO_DEL_CONTROL[tipo])}
      className="pz-campo__control"
      id={id}
      inputMode={tipo === 'importe' ? 'decimal' : undefined}
      aria-invalid={error ? true : invalidoDado}
      aria-describedby={descritoPor(id, ayuda, error, descritoDado)}
      {...(tipo === 'arroba' ? SIN_CORRECTOR : null)}
      {...resto}
    />
  );
  const suelto = tipo !== 'importe' && tipo !== 'buscador' && tipo !== 'arroba' && !conOjo;
  return (
    <MarcoDeCampo id={id} etiqueta={etiqueta} etiquetaOculta={etiquetaOculta || tipo === 'buscador'} ayuda={ayuda} error={error}>
      {tipo === 'importe' && (
        <div className="pz-campo__caja pz-campo__caja--importe">
          <span className="pz-campo__prefijo" aria-hidden="true">$</span>
          {control}
        </div>
      )}
      {tipo === 'buscador' && (
        <div className={conBorde ? 'pz-campo__caja pz-campo__caja--buscador pz-campo__caja--con-borde' : 'pz-campo__caja pz-campo__caja--buscador'}>
          <Icon name="search" size={18} className="pz-campo__lupa" />
          {control}
        </div>
      )}
      {tipo === 'arroba' && (
        <div className="pz-campo__caja pz-campo__caja--arroba">
          <span className="pz-campo__prefijo pz-campo__prefijo--arroba" aria-hidden="true">@</span>
          {control}
        </div>
      )}
      {conOjo && (
        <div className="pz-campo__caja pz-campo__caja--contrasena">
          {control}
          <button
            type="button"
            className="pz-campo__ojo"
            aria-label={aLaVista ? ojo.ocultar : ojo.mostrar}
            aria-pressed={aLaVista}
            onClick={() => setALaVista(!aLaVista)}
          >
            <Icon name={aLaVista ? 'eye-off' : 'eye'} size={20} />
          </button>
        </div>
      )}
      {suelto && control}
    </MarcoDeCampo>
  );
}

export type OpcionDeSelector = { valor: string; etiqueta: string; apagada?: boolean };

type PropsDeSelector = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'children'> & Comun & {
  opciones: readonly OpcionDeSelector[];
};

export function CampoSelector({ etiqueta, ayuda, error, opciones, id: idDado, 'aria-invalid': invalidoDado, 'aria-describedby': descritoDado, ...resto }: PropsDeSelector) {
  const idPropio = useId();
  const id = idDado ?? idPropio;
  return (
    <MarcoDeCampo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error}>
      <select
        className="pz-campo__control pz-campo__control--selector"
        id={id}
        aria-invalid={error ? true : invalidoDado}
        aria-describedby={descritoPor(id, ayuda, error, descritoDado)}
        {...resto}
      >
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor} disabled={opcion.apagada || undefined}>{opcion.etiqueta}</option>
        ))}
      </select>
    </MarcoDeCampo>
  );
}

type PropsDeArea = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className' | 'children'> & Comun;

export function CampoArea({ etiqueta, ayuda, error, id: idDado, 'aria-invalid': invalidoDado, 'aria-describedby': descritoDado, ...resto }: PropsDeArea) {
  const idPropio = useId();
  const id = idDado ?? idPropio;
  return (
    <MarcoDeCampo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error}>
      <textarea
        className="pz-campo__control pz-campo__control--area"
        id={id}
        aria-invalid={error ? true : invalidoDado}
        aria-describedby={descritoPor(id, ayuda, error, descritoDado)}
        {...resto}
      />
    </MarcoDeCampo>
  );
}

/** Deja sólo las cifras y nunca más que los casilleros. */
export function soloCifras(texto: string, celdas: number): string {
  return texto.replace(/\D/g, '').slice(0, celdas);
}

type PropsDeCodigo = Comun & {
  /** Las cifras escritas hasta ahora. */
  valor: string;
  alCambiar: (valor: string) => void;
  /** Cuántos casilleros. El código de mesa de la app tiene 5. */
  celdas?: number;
  /** Lo que va fijo delante de los casilleros, como «PA-». No se escribe. */
  prefijo?: string;
  apagado?: boolean;
  id?: string;
};

/**
 * Un solo campo real dibujado en casilleros: se puede pegar el código entero,
 * el cero inicial se conserva y el lector de pantalla lo lee como un campo.
 */
export function CampoDeCodigo({ etiqueta, ayuda, error, valor, alCambiar, celdas = 5, prefijo, apagado = false, id: idDado }: PropsDeCodigo) {
  const idPropio = useId();
  const id = idDado ?? idPropio;
  const proxima = Math.min(valor.length, celdas - 1);
  return (
    <MarcoDeCampo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error}>
      <div className="pz-codigo">
        {prefijo && <span className="pz-codigo__prefijo" aria-hidden="true">{prefijo}</span>}
        <div className="pz-codigo__celdas">
          <input
            type="text"
            className="pz-codigo__control"
            id={id}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={celdas}
            disabled={apagado || undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={descritoPor(id, ayuda, error)}
            value={valor}
            onChange={(e) => alCambiar(soloCifras(e.target.value, celdas))}
          />
          {Array.from({ length: celdas }, (_, i) => (
            <span key={i} className={i === proxima ? 'pz-codigo__celda pz-codigo__celda--proxima' : 'pz-codigo__celda'} aria-hidden="true">
              {valor[i] ?? ''}
            </span>
          ))}
        </div>
      </div>
    </MarcoDeCampo>
  );
}
