import './avatar.css';

/**
 * Avatar. Propuesta: ninguna pantalla lo usa todavía.
 *
 * El círculo con iniciales de las filas de persona (inventario 9.6), con el
 * color por persona de las fichas de la mesa (12.9, D1056 y D1079): ocho
 * tonos que se reparten por orden de llegada, todos legibles con letra blanca.
 * El círculo de 42 px de hoy elige entre seis colores según el nombre; aquí
 * se toma la paleta de las fichas, que es la última decidida.
 *
 * Sin `orden` usa los colores de la marca: celeste con letra azul.
 *
 * Con `foto` muestra la imagen recortada en círculo, como la foto de un amigo
 * (`.friend-avatar-image`). Con `falta` es la ficha de rayas de la mesa: en la
 * app, un «?» por cada persona esperada que todavía no se sumó (`.qc-ficha--falta`).
 */
export const PALETA_DE_PERSONAS = ['#1d4ed8', '#047857', '#b91c1c', '#7e22ce', '#a16207', '#0e7490', '#be185d', '#4d7c0f'] as const;

/** El tono de una persona según su orden de llegada. Vuelve a empezar al terminar. */
export function colorDePersona(orden: number): string {
  const total = PALETA_DE_PERSONAS.length;
  return PALETA_DE_PERSONAS[((Math.trunc(orden) % total) + total) % total]!;
}

/** La primera letra de las dos primeras palabras, en mayúscula. */
export function inicialesDe(nombre: string): string {
  return nombre.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((palabra) => palabra.charAt(0)).join('').toUpperCase();
}

export type TamanoDeAvatar = 'chico' | 'mediano' | 'grande';

type Props = {
  /** El nombre de la persona: de aquí salen las iniciales y lo que se lee. */
  nombre: string;
  /** Orden de llegada de la persona, desde 0: le da su color. */
  orden?: number;
  tamano?: TamanoDeAvatar;
  /** Otras iniciales, como «Tú». */
  iniciales?: string;
  /** Cuando el nombre ya está escrito al lado: el avatar no se lee. */
  decorativo?: boolean;
  /** La dirección de la foto. Tapa las iniciales, que quedan debajo por si no carga. */
  foto?: string;
  /** La ficha de quien todavía no hizo lo que se espera: borde de rayas, sin color. */
  falta?: boolean;
};

export function Avatar({ nombre, orden, tamano = 'mediano', iniciales, decorativo = false, foto, falta = false }: Props) {
  const clases = ['pz-avatar', `pz-avatar--${tamano}`];
  if (foto) clases.push('pz-avatar--foto');
  if (falta) clases.push('pz-avatar--falta');
  return (
    <span
      className={clases.join(' ')}
      role={decorativo ? undefined : 'img'}
      aria-label={decorativo ? undefined : nombre}
      aria-hidden={decorativo ? true : undefined}
      style={orden === undefined || falta ? undefined : { background: colorDePersona(orden), color: '#fff' }}
    >
      {iniciales ?? inicialesDe(nombre)}
      {foto && <img className="pz-avatar__foto" src={foto} alt="" />}
    </span>
  );
}

type PropsDeGrupo = {
  /** Cómo se lee el grupo entero, por ejemplo «5 personas en la mesa». */
  nombre: string;
  personas: readonly { nombre: string; orden?: number; falta?: boolean }[];
  /** Cuántos círculos se dibujan antes de contar el resto. */
  maximo?: number;
};

/** Los círculos chicos, pisándose, y «+N» por los que no entran. */
export function GrupoDeAvatares({ nombre, personas, maximo = 4 }: PropsDeGrupo) {
  const visibles = personas.slice(0, maximo);
  const resto = personas.length - visibles.length;
  return (
    <span className="pz-avatares" role="img" aria-label={nombre}>
      {visibles.map((persona, i) => (
        <Avatar key={i} nombre={persona.nombre} orden={persona.orden} falta={persona.falta} tamano="chico" decorativo />
      ))}
      {resto > 0 && <span className="pz-avatar pz-avatar--chico pz-avatar--resto" aria-hidden="true">+{resto}</span>}
    </span>
  );
}
