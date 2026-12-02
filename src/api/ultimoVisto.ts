import { useEffect, useState } from 'react';
import { duenoDeSesion } from './fotosEnMemoria';
import { loadSession, subscribeSession } from './storage';

/**
 * D237 · «Pestañas sin parpadeo»: lo ÚLTIMO QUE SE VIO en cada pestaña, para
 * que al volver se muestre enseguida mientras se pide de nuevo por detrás.
 *
 * Mati, en su video: cada pestaña se armaba de cero y volvía a mostrar el
 * estado de carga (esqueletos, «Cargando amigos…») aunque los datos llegaran en
 * 100–200 ms. Lo lento no era el servidor sino volver a empezar.
 *
 * 🔴 **Límites que no se mueven:**
 * - **Sólo en memoria.** Nunca `localStorage`, `sessionStorage` ni IndexedDB:
 *   son datos personales. Se pierde al recargar la página, a propósito.
 * - **Es de UNA cuenta.** Se guarda con el dueño de la sesión (familia y
 *   principal) y se vacía en cuanto la sesión cambia: al cerrar sesión, al
 *   entrar con otra cuenta o si otra pestaña del navegador cambia la sesión.
 *   Leer con otra cuenta adentro no devuelve nada.
 * - **Es sólo para MOSTRAR.** Ningún camino de acción (pagar, cerrar la mesa,
 *   aceptar, rechazar, unirse) lo lee: esos piden lo suyo. La guarda
 *   `ultimoVisto.test.ts` lista los únicos archivos que lo leen.
 * - **Siempre se vuelve a pedir.** Esto decide qué se ve en el primer cuadro,
 *   nunca reemplaza el pedido.
 * - 🔴 **T-01 (auditoría Codex total, ALTA): la cuenta se toma AL PEDIR.** Antes
 *   `guardar` tomaba la cuenta vigente cuando llegaba la respuesta: una tardía
 *   de la cuenta A se guardaba bajo la B. Ahora quien pide saca un `turno()`
 *   (la cuenta y la generación de ese momento) y `guardar(turno, …)` descarta
 *   la respuesta si cualquiera de las dos cambió: no se guarda ni se muestra
 *   (devuelve `null`). La generación sube con cada `vaciar`.
 */

/** T-01 · quién pidió: la cuenta y la generación del caché en el momento de pedir. */
export interface TurnoDeUltimoVisto {
  readonly dueno: string | null;
  readonly generacion: number;
}

export type ClaveUltimoVisto =
  | 'inicio.mesasAbiertas'
  /** D265 · los viajes abiertos, como burbujas en Inicio. */
  | 'inicio.viajesAbiertos'
  /** D271 · los restaurantes con gente por elegir de esos viajes, con el MISMO turno que la lista. */
  | 'inicio.pendientesDeViajes'
  | 'inicio.invitaciones'
  | 'inicio.avisoFoto'
  | 'sinLeer'
  | 'mesas.tusMesas'
  | 'mesas.historial'
  /** D293 · la primera página de mis restaurantes de viaje en Mesas. */
  | 'mesas.visitas'
  | 'amigos.amigos'
  | 'amigos.grupos'
  | 'amigos.solicitudes'
  /** D1055 · el resumen de Estadísticas, con la clave del período al que pertenece. */
  | 'estadisticas.resumen'
  /** D1055 · la primera página de Pagos y si quedan más. */
  | 'pagos.historial'
  /** D1055 · la lista de Avisos, ya decodificada. */
  | 'avisos.lista'
  /** D1055 · las tarjetas guardadas (banco o marca y últimos 4: dato personal, sólo en memoria como todo esto). */
  | 'tarjetas.metodos';

/**
 * Lo que depende de las mesas: se borra después de cualquier acción sobre una mesa. D293 · también las visitas de viaje
 * de Mesas: un ticket cuyo recibo abrió una mesa que cuenta para mí no es visita, y ocultar esa mesa lo vuelve visita.
 * D1055 · también el resumen de Estadísticas y la primera página de Pagos: pagar o cerrar una mesa los cambia.
 */
export const CLAVES_DE_MESAS: readonly ClaveUltimoVisto[] = [
  'inicio.mesasAbiertas',
  'inicio.invitaciones',
  'mesas.tusMesas',
  'mesas.historial',
  'mesas.visitas',
  'estadisticas.resumen',
  'pagos.historial',
];

/**
 * D1055 · lo de Avisos: se borra después de borrar uno o todos, marcar leído, aceptar o rechazar, y cuando el sin leer
 * sube (llegó un aviso nuevo). Aparte de las mesas, para que lo de las mesas no cambie por ellos.
 */
export const CLAVES_DE_AVISOS: readonly ClaveUltimoVisto[] = ['avisos.lista'];

/** Lo de Amigos: se borra después de aceptar, rechazar, cancelar, bloquear o tocar grupos. */
export const CLAVES_DE_AMIGOS: readonly ClaveUltimoVisto[] = ['amigos.amigos', 'amigos.grupos', 'amigos.solicitudes'];

interface Entrada {
  readonly valor: unknown;
  /** El JSON del valor: para saber si lo nuevo es igual sin recorrerlo. */
  readonly json: string;
}

function duenoVigente(): string | null {
  const sesion = loadSession();
  return sesion ? duenoDeSesion(sesion) : null;
}

export class UltimoVisto {
  private dueno: string | null = null;
  /** T-01 · sube con cada `vaciar`: lo pedido antes ya no se guarda. */
  private generacion = 0;
  private readonly entradas = new Map<ClaveUltimoVisto, Entrada>();
  /** C-07 · las memorias por cuenta (`MemoriaDeCuenta`) se borran con cada `vaciar`. */
  private readonly alVaciar = new Set<() => void>();

  constructor(private readonly vigente: () => string | null = duenoVigente) {}

  /** Lo último visto con la cuenta de ahora, o `undefined`. */
  leer<T>(clave: ClaveUltimoVisto): T | undefined {
    const ahora = this.vigente();
    if (ahora === null || ahora !== this.dueno) {
      // Otra cuenta, o ninguna: lo guardado no es de quien mira.
      if (this.dueno !== null) this.soltar();
      return undefined;
    }
    return this.entradas.get(clave)?.valor as T | undefined;
  }

  /** T-01 · se saca ANTES de pedir: la cuenta y la generación de este momento. */
  turno(): TurnoDeUltimoVisto {
    return { dueno: this.vigente(), generacion: this.generacion };
  }

  /**
   * ¿Lo pedido con este turno sigue siendo de la cuenta de ahora, y nada se
   * vació desde entonces? Quien llama lo usa también en el error: un fallo
   * tardío de otra cuenta no borra ni muestra nada.
   */
  esDeAhora(turno: TurnoDeUltimoVisto): boolean {
    return this.sigue(turno);
  }

  /**
   * C334D · e14:H1 · ¿hay una cuenta adentro ahora? Una pantalla cuyo pedido quedó viejo (`guardar` devolvió `null`)
   * vuelve a pedir sólo si la hay: sin sesión no hay nada que pedir, y así no queda pidiendo en bucle.
   */
  hayCuenta(): boolean {
    return this.vigente() !== null;
  }

  private sigue(turno: TurnoDeUltimoVisto): boolean {
    return turno.dueno !== null && turno.dueno === this.vigente() && turno.generacion === this.generacion;
  }

  /**
   * Guarda lo que llegó y devuelve lo que hay que mostrar: si es IGUAL a lo
   * guardado, el MISMO objeto de antes, así React no vuelve a dibujar nada.
   *
   * 🔴 T-01 · `null` si ya no es de quien lo pidió (otra cuenta, sin sesión o
   * un `vaciar` en el medio): no se guarda y el que llama NO lo muestra.
   */
  guardar<T>(turno: TurnoDeUltimoVisto, clave: ClaveUltimoVisto, valor: T): { readonly valor: T } | null {
    if (!this.sigue(turno)) return null;
    if (turno.dueno !== this.dueno) {
      // La primera vez con esta cuenta (o la sesión cambió sin aviso): lo de otra no queda.
      if (this.dueno !== null) this.soltar();
      this.dueno = turno.dueno;
    }
    let json: string;
    try {
      json = JSON.stringify(valor);
    } catch {
      return { valor };
    }
    const antes = this.entradas.get(clave);
    if (antes && antes.json === json) return { valor: antes.valor as T };
    this.entradas.set(clave, { valor, json });
    return { valor };
  }

  /**
   * D237 · llegó el sin leer: si SUBIÓ respecto de lo guardado, puede haber
   * llegado un aviso de una mesa (te aceptaron, te invitaron, se cerró) y lo de
   * las mesas se borra. D1055 · también la lista de Avisos: llegó uno nuevo.
   * Devuelve lo que hay que mostrar, o `null` (T-01).
   */
  registrarSinLeer(turno: TurnoDeUltimoVisto, ahora: number): { readonly valor: number } | null {
    if (!this.sigue(turno)) return null;
    if (subioSinLeer(this.leer<number>('sinLeer'), ahora)) this.olvidar(...CLAVES_DE_MESAS, ...CLAVES_DE_AVISOS);
    return this.guardar(turno, 'sinLeer', ahora);
  }

  olvidar(...claves: readonly ClaveUltimoVisto[]): void {
    for (const clave of claves) this.entradas.delete(clave);
  }

  /** Todo afuera, y lo pedido hasta ahora ya no se guarda (T-01). */
  vaciar(): void {
    this.soltar();
    this.generacion += 1;
    for (const oyente of [...this.alVaciar]) oyente();
  }

  /** C-07 · avisa cada `vaciar` (cambio de cuenta o de sesión). */
  alVaciarse(oyente: () => void): () => void {
    this.alVaciar.add(oyente);
    return () => this.alVaciar.delete(oyente);
  }

  /**
   * Suelta lo de una cuenta que ya no es la de ahora, SIN subir la generación:
   * lo que la cuenta de ahora ya pidió es suyo y tiene que poder llegar (si no,
   * su pantalla se quedaría esperando). Lo de la otra cuenta lo frena el dueño
   * del turno.
   */
  private soltar(): void {
    this.entradas.clear();
    this.dueno = null;
  }

  /**
   * Se engancha a la sesión: si cambia el dueño (o no hay), se vacía todo.
   * C-07 · también con la caché vacía: cada cambio de dueño (cerrar sesión,
   * entrar, otra cuenta) sube la generación, así ningún turno anterior vale y
   * las memorias por cuenta se borran. Un refresco de tokens no cambia el dueño.
   */
  vigilarSesion(suscribir: (oyente: () => void) => () => void): () => void {
    let visto = this.vigente();
    return suscribir(() => {
      const ahora = this.vigente();
      if (ahora !== visto || (this.dueno !== null && ahora !== this.dueno)) {
        visto = ahora;
        this.vaciar();
      }
    });
  }

  /** Sólo para tests. */
  tamano(): number {
    return this.entradas.size;
  }
}

/** El de la app. Lo engancha a la sesión `AuthProvider` (`vigilarUltimoVistoConLaSesion`). */
export const ultimoVisto = new UltimoVisto();

export function vigilarUltimoVistoConLaSesion(): () => void {
  return ultimoVisto.vigilarSesion(subscribeSession);
}

/**
 * Borra todo lo que depende de las mesas (después de una acción sobre una mesa). C334D · par:N1 · también la lista de
 * Avisos: el dueño saca los avisos de una mesa borrada de la app (`ocultamientos-v1.json`, `GET /notifications`: «sale»),
 * y aceptar una invitación o salir de una mesa también cambian la bandeja. Cuesta que, después de pasar por una mesa, la
 * próxima visita a Avisos se pida de cero, como ya pasa con las demás claves de las mesas.
 */
export function olvidarLoDeMesas(): void {
  ultimoVisto.olvidar(...CLAVES_DE_MESAS, ...CLAVES_DE_AVISOS);
}

/**
 * D265 · borra los viajes abiertos de Inicio después de crear, aceptar, salir o cerrar un viaje: son las acciones que
 * agregan, sacan o cambian de estado una burbuja.
 */
/** D276 · lo de Viajes que vive fuera de este caché (los viajes de hoy de la cámara) se registra acá. */
const alOlvidarViajes = new Set<() => void>();
export function alOlvidarLoDeViajes(fn: () => void): void {
  alOlvidarViajes.add(fn);
}

export function olvidarLoDeViajes(): void {
  ultimoVisto.olvidar('inicio.viajesAbiertos', 'inicio.pendientesDeViajes');
  // D293 · las visitas de Mesas también: salir de un viaje las saca, y cerrarlo fija lo que me toca.
  ultimoVisto.olvidar('mesas.visitas');
  // D1055 · y el resumen de Estadísticas: el dueño lo calcula al leer con los tickets de los viajes (corregir uno lo
  // cambia, D278-3), así que después de una acción de Viajes no se muestra el de antes.
  ultimoVisto.olvidar('estadisticas.resumen');
  for (const fn of [...alOlvidarViajes]) fn();
}

/** Borra todo lo de Amigos (después de responder, bloquear o tocar grupos). */
export function olvidarLoDeAmigos(): void {
  ultimoVisto.olvidar(...CLAVES_DE_AMIGOS);
}

/** D1055 · borra la lista de Avisos (después de borrar, marcar leído, aceptar o rechazar). */
export function olvidarLoDeAvisos(): void {
  ultimoVisto.olvidar(...CLAVES_DE_AVISOS);
}

/**
 * D1055 · «nunca para botones que hacen algo»: mientras lo que se ve viene de la memoria, lo que tiene botones queda
 * inerte (ni toques ni foco) hasta que llega la respuesta, que suele tardar 100–200 ms. Se pone con una ref y no con
 * un efecto para que valga desde el primer cuadro dibujado.
 */
export function inerteSi(activo: boolean): (el: HTMLElement | null) => void {
  return (el) => {
    if (el) el.inert = activo;
  };
}

/**
 * D237 · el sin leer subió respecto de lo último visto: puede haber llegado un
 * aviso de una mesa (te aceptaron, te invitaron, se cerró), así que lo de las
 * mesas guardado puede estar viejo.
 */
export function subioSinLeer(antes: number | undefined, ahora: number): boolean {
  return antes !== undefined && ahora > antes;
}

/** Cuánto se espera, en la PRIMERA carga, antes de mostrar un esqueleto o «Cargando…». */
export const ESPERA_ANTES_DEL_ESQUELETO_MS = 300;

/**
 * D237 · `true` recién cuando `cargando` lleva {@link ESPERA_ANTES_DEL_ESQUELETO_MS}
 * seguidos. Si los datos llegan antes —lo habitual, 100–200 ms— el esqueleto no
 * se ve nunca: un parpadeo de 100 ms no informa nada y promete una forma que
 * capaz no es la de lo que llega.
 */
export function useEsperaVisible(cargando: boolean, ms: number = ESPERA_ANTES_DEL_ESQUELETO_MS): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!cargando) {
      setVisible(false);
      return undefined;
    }
    const id = setTimeout(() => setVisible(true), ms);
    return () => clearTimeout(id);
  }, [cargando, ms]);
  return cargando && visible;
}
