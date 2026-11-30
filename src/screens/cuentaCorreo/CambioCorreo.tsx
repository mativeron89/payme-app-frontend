import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '../../components/Icon';
import { api } from '../../api';
import { extractApiError } from '../../api/errors';
import type { StoredSession } from '../../api/storage';
import './cambioCorreo.css';
import { useIdioma } from '../../i18n/idioma';

type Estado = 'oculto' | 'disponible' | 'formulario' | 'aceptado' | 'externa' | 'sin-clave';

// La tarjeta reúne dos capacidades independientes. Una fila nula deja sitio sólo a Google.
export function useCambioCorreo(session: StoredSession, consultar: boolean) {
  const { t } = useIdioma();
  const [estado, cambiar] = useState<Estado>('oculto');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ocupado = useRef(false);
  const correo = useRef<HTMLInputElement>(null);
  const clave = useRef<HTMLInputElement>(null);
  const accion = useRef<HTMLButtonElement>(null);
  const aviso = useRef<HTMLParagraphElement>(null);
  const devolverFoco = useRef(false);

  const sesionActual = useRef(session);
  useEffect(() => { sesionActual.current = session; }, [session]);

  useEffect(() => {
    let vigente = true;
    cambiar('oculto');
    async function consultarCapacidad() {
      const config = await api.getConfig();
      if (!vigente || config?.features?.account_email_change !== true) return;
      const proveedores = await api.getLinkedProviders(sesionActual.current);
      if (vigente && proveedores.length === 0) cambiar('disponible');
    }
    if (!consultar) return;
    void consultarCapacidad().catch(() => { if (vigente) cambiar('oculto'); });
    return () => { vigente = false; };
  }, [consultar, session.family_id, session.principal_id]);

  useEffect(() => {
    if (estado === 'formulario') correo.current?.focus();
    else if (estado === 'disponible' && devolverFoco.current) accion.current?.focus();
    else aviso.current?.focus();
  }, [estado]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!correo.current || !clave.current || ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setError('');
    try {
      const pedido = api.requestEmailChange(correo.current.value.trim(), clave.current.value, session);
      clave.current.value = '';
      await pedido;
      cambiar('aceptado');
    } catch (err) {
      const { code, status } = extractApiError(err);
      if (code === 'email_change_external_identity') cambiar('externa');
      else if (code === 'password_required_for_email_change') cambiar('sin-clave');
      else if (status === 404) cambiar('oculto');
      else if (status === 429) setError(t('Demasiados intentos. Intenta más tarde.'));
      else if (code === 'reauthentication_failed') setError(t('La contraseña no es correcta.'));
      else if (code === 'email_unchanged') setError(t('Escribe un correo distinto del actual.'));
      else setError(t('No pudimos solicitar el cambio. Intenta de nuevo.'));
    } finally {
      ocupado.current = false;
      setEnviando(false);
    }
  }

  if (!consultar || estado === 'oculto') return null;
  if (estado !== 'formulario') return (
    <>
      {estado !== 'disponible' && (
        <p className="cambio-correo-aviso" ref={aviso} tabIndex={-1} role="status">
          {estado === 'aceptado' && t('Si el correo es válido, te mandamos un link para confirmarlo.')}
          {estado === 'externa' && t('Cambia tu correo en tu cuenta vinculada, por ejemplo, en Google.')}
          {estado === 'sin-clave' && t('Tu cuenta necesita una contraseña para cambiar el correo.')}
        </p>
      )}
      {(estado === 'disponible' || estado === 'aceptado') && (
        <button ref={accion} type="button" className="list-row cambio-correo-accion" onClick={() => cambiar('formulario')}>
          <span className="cambio-correo-icono"><Icon name="mail" size={16} /></span>
          <span className="cambio-correo-rotulo">{t('Cambiar correo')}</span>
          <span className="cambio-correo-flecha"><Icon name="arrow-right" size={16} /></span>
        </button>
      )}
    </>
  );
  return (
    <form className="cuentas-conectadas-paso cambio-correo-form" aria-label={t('Cambiar correo')} onSubmit={enviar}>
      <label className="ingreso-campo">
        <span>{t('Correo nuevo')}</span>
        <input ref={correo} className="input" type="email" maxLength={255} autoComplete="off" required />
      </label>
      <label className="ingreso-campo">
        <span>{t('Contraseña actual')}</span>
        <input ref={clave} className="input" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert" className="ingreso-error">{error}</p>}
      <button type="submit" disabled={enviando} className="btn btn-navy">
        {enviando ? t('Un segundo…') : t('Enviar link de confirmación')}
      </button>
      <button type="button" disabled={enviando} className="login-toggle" onClick={() => {
        devolverFoco.current = true;
        setError('');
        cambiar('disponible');
      }}>{t('Cancelar')}</button>
    </form>
  );
}
