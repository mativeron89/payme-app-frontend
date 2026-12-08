import { useEffect, useRef, useState } from 'react';
import { abrirCamaraNativa, alRecibirFotoDeLaCamara } from '../camara/camaraNativa';
import { useIdioma } from '../i18n/idioma';
import { decodificarQr } from '../qr/decodificarQr';
import { parseHash } from '../router';
import { Icon } from './Icon';
import './escanearQrDeMesa.css';

type Estado = 'listo' | 'leyendo' | 'ajeno' | 'ilegible';

/** El hash se entrega al mismo listener que recibe una invitación externa.
 * El router y la pantalla de mesa se ocupan de la sesión y del token. */
function abrirLinkDeMesa(texto: string): boolean {
  let url: URL;
  try { url = new URL(texto); } catch { return false; }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.origin !== window.location.origin || url.username || url.password) return false;
  const ruta = parseHash(url.hash);
  if (ruta.page !== 'mesa' || !ruta.param) return false;
  const [camino] = url.hash.split('?');
  if (camino !== '#/mesa/' + encodeURIComponent(ruta.param) || ruta.param.includes('/')) return false;
  if ([...ruta.query.keys()].some(k => k !== 't') || ruta.query.getAll('t').length > 1 || url.hash.split('?').length > 2) return false;
  window.location.hash = url.hash;
  return true;
}

export function EscanearQrDeMesa() {
  const { t } = useIdioma();
  const [estado, cambiar] = useState<Estado>('listo');
  const retirar = useRef<(() => void) | undefined>();
  const lectura = useRef<AbortController>();
  useEffect(() => () => {
    retirar.current?.();
    lectura.current?.abort();
  }, []);

  function abrir() {
    retirar.current?.();
    const cancelar = () => {
      retirar.current?.();
      retirar.current = undefined;
    };
    retirar.current = alRecibirFotoDeLaCamara(async foto => {
      cancelar();
      lectura.current?.abort();
      const control = new AbortController();
      lectura.current = control;
      cambiar('leyendo');
      const texto = await decodificarQr(foto, control.signal);
      if (control.signal.aborted) return;
      lectura.current = undefined;
      if (texto === null) cambiar('ilegible');
      else if (!abrirLinkDeMesa(texto)) cambiar('ajeno');
      else cambiar('listo');
    }, cancelar);
    try { abrirCamaraNativa('qr'); } catch { cancelar(); }
  }

  const error = estado === 'ajeno' || estado === 'ilegible';
  return (
    <section className={`unirse-burbuja escanear-qr${error ? ' escanear-qr--error' : ''}`}>
      <button type="button" className="launch unirse-cabecera" disabled={estado === 'leyendo'} onClick={abrir}>
        <span className="launch-ico" aria-hidden="true"><Icon name="qr" size={22} /></span>
        <span className="launch-label" aria-live="polite">{estado === 'leyendo' ? t('Leyendo el QR…') : t('Escanear QR de la mesa')}</span>
      </button>
      {error && <div className="unirse-cuerpo">
        <p className="unirse-aviso escanear-qr-aviso" role="alert">{estado === 'ajeno' ? t('Ese QR no es de una mesa de PayMe.') : t('No pudimos leer el QR. Saca otra foto con el QR entero y buena luz.')}</p>
        <button type="button" className="btn btn-secondary" onClick={abrir}>{t('Probar de nuevo')}</button>
      </div>}
    </section>
  );
}
