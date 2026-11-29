import { isValidElement, type ReactNode } from 'react';
import { CodigoQr } from '../CodigoQr';
import { Icon } from '../Icon';

/**
 * C318 · D1018 (recomendación 6) · «Compartir por WhatsApp» en la hoja del
 * engranaje de «Tu mesa».
 *
 * El mensaje es el MISMO que arma «Compartir la mesa» (`CreateMesaFlow.tsx`,
 * botón «WhatsApp»): el código y el link, nada más. Se copia el texto acá, sin
 * editar ese archivo, para que las dos superficies digan lo mismo; si una
 * cambia, `traduccion.test.ts` sigue exigiendo la misma clave en las dos.
 *
 * El link es el que ya codifica el QR de la hoja, que es el que copia «Copiar
 * link» (D631). No se pide otro ni se arma uno: sin QR no hay botón.
 */

type T = (s: string, ...a: unknown[]) => string;

/** El texto que viaja: «Súmate a la mesa {código} en PayMe: {link}». */
export function mensajeDeWhatsApp(codigo: string, link: string, t: T): string {
  return t('Súmate a la mesa {0} en PayMe: {1}', codigo, link);
}

/** `https://wa.me/?text=` con el mensaje codificado entero (el link trae `?`, `&` y `=`). */
export function enlaceDeWhatsApp(codigo: string, link: string, t: T): string {
  return `https://wa.me/?text=${encodeURIComponent(mensajeDeWhatsApp(codigo, link, t))}`;
}

/**
 * La hoja recibe el QR ya armado por quien la abre (`MesaDetailView`). El link
 * y el código salen de ese mismo elemento: así el botón no puede llevar otro
 * link que el del QR. Cualquier otra cosa, o un link vacío, es `null`.
 */
export function linkDelQrDeLaHoja(qr: ReactNode): { readonly link: string; readonly codigo: string } | null {
  if (!isValidElement<{ texto?: unknown; codigo?: unknown }>(qr) || qr.type !== CodigoQr) return null;
  const { texto, codigo } = qr.props;
  if (typeof texto !== 'string' || texto === '' || typeof codigo !== 'string' || codigo === '') return null;
  return { link: texto, codigo };
}

/** El botón: un enlace que abre WhatsApp aparte, sin mandar la página de origen. */
export function BotonWhatsAppDeLaMesa({ codigo, link, t }: {
  readonly codigo: string;
  readonly link: string;
  readonly t: T;
}) {
  return (
    <a
      className="btn share-wa miparte-wa"
      href={enlaceDeWhatsApp(codigo, link, t)}
      target="_blank"
      rel="noreferrer"
    >
      <Icon name="message" size={18} className="ico-inline" /> {t('Compartir por WhatsApp')}
    </a>
  );
}
