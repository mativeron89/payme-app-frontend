import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { extractApiError } from '../../api/errors';
import { intentoDeConfirmacion } from '../../api/emailChangeLink';
import { useIdioma } from '../../i18n/idioma';
import { navigate } from '../../router';
import './cambioCorreo.css';

export function ConfirmarCorreo() {
  const { t } = useIdioma();
  const intento = intentoDeConfirmacion();
  const [estado, cambiar] = useState<'espera' | 'listo' | 'invalido' | 'error'>('espera');
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let vigente = true;
    const encabezado = titulo.current;
    if (encabezado && document.activeElement !== encabezado) {
      // Al abrir el enlace en frío, el navegador puede considerar visible incluso el foco inicial.
      encabezado.toggleAttribute('data-foco-inicial', !document.activeElement?.matches(':focus-visible'));
      encabezado.focus();
    }
    if (intento) {
      cambiar('espera');
      void intento(api.confirmEmailChange).then(
        () => { if (vigente) cambiar('listo'); },
        err => {
          if (vigente) cambiar(extractApiError(err).code === 'email_change_invalid' ? 'invalido' : 'error');
        },
      );
    } else cambiar('invalido');
    return () => { vigente = false; };
  }, [intento]);
  return (
    <main className="login-screen recovery-screen">
      <section className="login-card recovery-card confirmar-correo">
        <h1 className="h2" ref={titulo} tabIndex={-1}
          onKeyDown={e => e.currentTarget.removeAttribute('data-foco-inicial')}
          onBlur={e => e.currentTarget.removeAttribute('data-foco-inicial')}>
          {t('Confirmar cambio de correo')}
        </h1>
        {estado === 'espera' && <p role="status">{t('Un segundo…')}</p>}
        {estado === 'listo' && <p role="status">{t('Listo, tu correo cambió.')}</p>}
        {estado === 'invalido' && <p role="alert">{t('El link venció o ya se usó. Solicita el cambio de nuevo.')}</p>}
        {estado === 'error' && <p role="alert">{t('No pudimos confirmar el cambio de correo.')}</p>}
        {estado !== 'espera' && <button type="button" className="btn btn-primary" onClick={() => navigate('home')}>{t('Inicio')}</button>}
      </section>
    </main>
  );
}
