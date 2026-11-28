/** La credencial del enlace sólo existe hasta que comienza su único POST. */
export const RUTA_CONFIRMACION_CORREO = '/mas/confirmar-correo';
export const HASH_CONFIRMACION_CORREO = '#/cuenta/correo/confirmar';

type Confirmar = (credencial: string) => Promise<void>;
type Intento = (confirmar: Confirmar) => Promise<void>;

let intento: Intento | null = null;

export function descartarConfirmacionCorreo(): void {
  intento = null;
}

export function esEnlaceDeCorreo(hash: string): boolean {
  return hash.split('?')[0] === HASH_CONFIRMACION_CORREO;
}

export function capturarEnlaceDeCorreo(permitirToken: boolean): boolean {
  const { hash } = window.location;
  if (!esEnlaceDeCorreo(hash)) return false;
  descartarConfirmacionCorreo();
  let credencial = permitirToken ? /^#\/cuenta\/correo\/confirmar\?token=([a-zA-Z0-9_-]{43})$/.exec(hash)?.[1] : undefined;
  window.history.replaceState(null, '', RUTA_CONFIRMACION_CORREO);
  if (window.location.pathname !== RUTA_CONFIRMACION_CORREO || window.location.hash || window.location.search) {
    throw new Error('email_change_url_cleanup_failed');
  }
  if (credencial) {
    let pendiente: Promise<void>;
    intento = confirmar => {
      if (credencial) {
        pendiente = confirmar(credencial);
        credencial = undefined;
      }
      return pendiente;
    };
  }
  return true;
}

export function intentoDeConfirmacion(): Intento | null {
  return intento;
}
