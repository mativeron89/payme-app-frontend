import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type BlockedUser } from '../api';
import { isCurrentSession } from '../api/storage';
import { useAuth } from '../auth/AuthContext';
import { useIdioma } from '../i18n/idioma';
import { AppHeaderBack } from '../components/AppHeader';
import { AppBottomBar } from '../components/AppBottomBar';
import { Avatar, useToast } from '../components/ui';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';
import { Icon } from '../components/Icon';
import './bloqueados.css';
import { FilaConInformacion } from '../components/InformacionDeAmigo';
import { extractApiError } from '../api/errors';
import { primerNombre } from '../utils/identity';

/** D787: no caché ni almacenamiento; al cerrar se descarta toda la lista. */
export function Bloqueados({ onBack }: { onBack: () => void }) {
  const { t } = useIdioma();
  const { session } = useAuth();
  const toast = useToast();
  const title = useRef<HTMLHeadingElement>(null);
  const epoch = useRef(0);
  const alive = useRef(true);
  const [people, setPeople] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!session || !isCurrentSession(session)) return;
    const request = ++epoch.current;
    setError(false);
    setPeople(null);
    title.current?.focus();
    try {
      const response = await api.getBlockedUsers();
      if (alive.current && request === epoch.current && isCurrentSession(session)) setPeople(response.blocked);
    } catch {
      if (alive.current && request === epoch.current && isCurrentSession(session)) setError(true);
    }
  }, [session]);
  useEffect(() => {
    alive.current = true;
    title.current?.focus();
    void load();
    return () => { alive.current = false; epoch.current += 1; };
  }, [load]);

  async function unblock(person: BlockedUser) {
    if (busy || !session || !isCurrentSession(session)) return;
    if (!window.confirm(t('¿Desbloquear a {0}? No se va a sumar a tus amigos, pero va a poder mandarte solicitudes de nuevo.', person.full_name))) return;
    setBusy(true);
    try {
      await api.unblockUser(person.id);
      if (!alive.current || !isCurrentSession(session)) return;
      toast(t('Desbloqueaste a {0}', person.full_name));
      await load();
      title.current?.focus();
    } catch (error) {
      if (!alive.current || !isCurrentSession(session)) return;
      const failure = extractApiError(error);
      if (failure.status === 404 && failure.code === 'block_not_found') await load();
      else toast(t('No pudimos desbloquear a {0}', person.full_name));
    } finally {
      if (alive.current && isCurrentSession(session)) {
        setBusy(false);
        title.current?.focus();
      }
    }
  }

  return <div className="screen has-appbar">
    <AppHeaderBack nombreDePila={primerNombre(session) ?? undefined} onBack={onBack} />
    <div className="title-card">
      <FilaDeTitulo icono="escudo">
        <h1 ref={title} tabIndex={-1} className="title-card-title">{t('Bloqueados')}</h1>
      </FilaDeTitulo>
    </div>
    <div className="scroll bloqueados-cuerpo">
      {error ? (
        <div role="alert" className="aviso-empty bloqueados-estado">
          <span className="aviso-empty-icono bloqueados-icono--aviso" aria-hidden="true"><Icon name="warning" size={28} /></span>
          <div className="aviso-empty-titulo">{t('No pudimos cargar tus bloqueados')}</div>
          <button className="btn btn-navy btn-fit btn-tactil" type="button" onClick={() => void load()}>{t('Reintentar')}</button>
        </div>
      ) : people === null ? <div className="loading" role="status">{t('Cargando…')}</div>
      : people.length === 0 ? (
        <div className="aviso-empty bloqueados-estado" role="status">
          <span className="aviso-empty-icono" aria-hidden="true"><Icon name="users" size={28} /></span>
          <div className="aviso-empty-titulo">{t('No bloqueaste a nadie')}</div>
        </div>
      ) : (
        <ul className="card bloqueados-lista">
          {people.map(person => (
            <li key={person.id}>
              <FilaConInformacion persona={person}>
                <div className="bloqueados-fila">
                  <Avatar name={person.full_name} variant="marca" />
                  <div className="fr-name"><div className="n">{person.full_name}</div></div>
                  <button className="btn btn-ghost btn-fit btn-tactil" type="button" disabled={busy}
                    aria-label={t('Desbloquear a {0}', person.full_name)} onClick={() => void unblock(person)}>
                    {t('Desbloquear')}
                  </button>
                </div>
              </FilaConInformacion>
            </li>
          ))}
        </ul>
      )}
    </div>
    <AppBottomBar active="mas" />
  </div>;
}
