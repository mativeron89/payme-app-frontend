/**
 * El dominio de cada superficie sale del entorno de build, para que un ambiente
 * que no es producción (DEV en AWS) no mande a las personas a producción.
 *
 * Puro y sin `import.meta.env`: lo usan el bundle y las configuraciones de Vite,
 * que corren en Node.
 */

export const URL_APP_POR_DEFECTO = 'https://app.paymemx.com';

const LOCALES = ['localhost', '127.0.0.1', '[::1]'];

/**
 * El origen declarado, normalizado (`https://host[:puerto]`, sin barra final).
 * Ausente o vacío: el valor por defecto. Cualquier otra cosa lanza, así el build
 * falla en lugar de publicar enlaces rotos. `http` sólo para un host local.
 */
export function origenConfigurable(valor: string | undefined, porDefecto: string, nombre: string): string {
  const declarado = (valor ?? '').trim();
  if (!declarado) return porDefecto;
  let url: URL;
  try {
    url = new URL(declarado);
  } catch {
    throw new Error(`${nombre} no es una URL válida. Ejemplo: ${porDefecto}`);
  }
  const protocolo = url.protocol === 'https:' || (url.protocol === 'http:' && LOCALES.includes(url.hostname));
  const host = LOCALES.includes(url.hostname) || /^[a-z0-9.-]+$/.test(url.hostname);
  if (!protocolo || !host || (declarado !== url.origin && declarado !== `${url.origin}/`)) {
    throw new Error(`${nombre} tiene que ser sólo el origen https, sin ruta ni parámetros. Ejemplo: ${porDefecto}`);
  }
  return url.origin;
}
