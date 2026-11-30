import { ManijaDeLaHoja } from './ManijaDeLaHoja';
import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIdioma } from '../i18n/idioma';
import { useHojaModal } from './useHojaModal';
import { BotonWhatsAppDeLaMesa, linkDelQrDeLaHoja } from './miparte/whatsappDeLaMesa';
import '../styles/ux-miparte.css';

/**
 * D360-4b · «En la burbuja de la mesa, arriba a la izquierda tiene que haber un
 * engranaje de configuración, eso abre el código para unirse y la propina (para
 * poder modificarla)» (literal de Mati). D469 lo pasó arriba a la derecha.
 *
 * La hoja que abre el engranaje de «Tu mesa» (sólo el organizador): el código
 * para unirse, como texto para dictarlo; el QR del link (D622 · AF-3, D631);
 * «Copiar link» e «Invitar amigos»
 * (D379, Mati: «Pasarlos al engranaje»); y el selector de la propina de la mesa
 * (D344), el mismo de «Compartir la mesa». Es modal (`useHojaModal`: foco
 * adentro, Escape cierra, la pantalla de atrás inerte), como «Antes de cerrar».
 *
 * No decide nada: los botones de compartir, el selector y su `PUT /tip` siguen
 * siendo de `MesaDetailView`, `MesaScreen` y `propinaDeLaMesa.ts`; acá sólo se
 * dibujan.
 *
 * C318 · D1018 (recomendación 6) · entre el QR y «Copiar link», «Compartir por
 * WhatsApp» con el link del MISMO QR (`linkDelQrDeLaHoja`): sin QR, sin botón.
 */
export function HojaDeLaMesa({
  codigo,
  qr = null,
  compartir,
  propina,
  onCerrar,
}: {
  /** El código para unirse, o `null` si la mesa ya no recibe gente. */
  codigo: string | null;
  /** D622 · AF-3 · el QR del mismo link que «Copiar link», entre el código y los botones; `null` sin link. */
  qr?: ReactNode;
  /** D379 · «Copiar link» e «Invitar amigos» (con su panel), o `null` si la mesa ya no recibe gente. */
  compartir: ReactNode;
  /**
   * El selector de la propina de la mesa; si ya no se puede cambiar, la propina
   * leída (D469: así el engranaje queda después de «Listo»); o `null`.
   */
  propina: ReactNode;
  onCerrar: () => void;
}) {
  const { t } = useIdioma();
  const whatsapp = linkDelQrDeLaHoja(qr);
  const hoja = useRef<HTMLDivElement | null>(null);
  const cerrar = useRef<HTMLButtonElement | null>(null);
  useHojaModal(hoja, cerrar, onCerrar);
  return createPortal(
    <div className="sheet-overlay" onClick={onCerrar}>
      <div
        ref={hoja}
        className="sheet hoja-de-la-mesa"
        role="dialog"
        aria-modal="true"
        aria-label={t('Configuración de la mesa')}
        onClick={(e) => e.stopPropagation()}
      >
        <ManijaDeLaHoja />
        <div className="sheet-head">
          <span className="sheet-title">{t('Configuración de la mesa')}</span>
          <button ref={cerrar} type="button" className="sheet-close" aria-label={t('Cerrar')} onClick={onCerrar}>✕</button>
        </div>
        {codigo !== null && (
          <p className="mesa-codigo-para-unirse">
            {t('Código para unirse:')} <strong>{codigo}</strong>
          </p>
        )}
        {qr}
        {whatsapp && <BotonWhatsAppDeLaMesa codigo={whatsapp.codigo} link={whatsapp.link} t={t} />}
        {compartir}
        {propina}
      </div>
    </div>,
    document.body,
  );
}
