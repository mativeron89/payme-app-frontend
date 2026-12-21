import { useAuth } from '../../auth/AuthContext';
import { primerNombre } from '../../utils/identity';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { extractApiError } from '../../api/errors';
import type { Actividad, ItemPlan } from '../../api/viajesItinerario';
import { AppHeaderBack } from '../../components/AppHeader';
import { Icon } from '../../components/Icon';
import { FilaDeTitulo } from '../../components/TarjetaDeTitulo';
import { useIdioma, type Idioma } from '../../i18n/idioma';
import { formatMoneda } from '../../utils/format';
import { apilarCentinela } from '../../utils/centinelaDeAtras';
import { fechaCortaViaje, type T } from './viajesView';
import { recorridosDelDia } from './recorrido';
import { lugarVisible } from './planVisita';
import './itinerario.css';

export function fechaLocal(d: Date) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
export function dia(fecha: string, idioma: Idioma) {
  const dias = idioma === 'es' ? ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return dias[new Date(fecha + 'T12:00:00Z').getUTCDay()] + ' ' + fechaCortaViaje(fecha, idioma);
}
export function diaEnFrase(fecha: string, idioma: Idioma) {
  const texto = dia(fecha, idioma);
  return idioma === 'es' ? texto.toLowerCase() : texto;
}
export const cantidad = (n: number, t: T) => n === 1 ? t('1 actividad') : t('{0} actividades', n);

export function resumenProximo(items: Actividad[], ahora: Date, idioma: Idioma, t: T) {
  const hoy = fechaLocal(ahora);
  const siguiente = new Date(ahora);
  siguiente.setDate(ahora.getDate() + 1);
  const a = items.find(x => x.fecha >= hoy);
  if (!a) return cantidad(items.length, t);
  const manana = idioma === 'en' ? 'Tomorrow' : 'Mañana';
  const cuando = a.fecha === hoy ? t('Hoy') : a.fecha === fechaLocal(siguiente) ? manana : null;
  const hora = a.hora && idioma === 'en' ? a.hora.replace(/^0/, '') : a.hora;
  return (cuando ? cuando + (hora ? ' ' + hora : '') : fechaCortaViaje(a.fecha, idioma)) + ' · ' + a.titulo;
}

export function FilaPlan({ importar = false, abrir, resumen, desactivada }: {
  importar?: boolean; abrir: (origen: HTMLButtonElement) => void; resumen: string; desactivada?: boolean;
}) {
  const { t } = useIdioma();
  return <button type="button" className="nts-fila iti-fila" onClick={e => abrir(e.currentTarget)} disabled={desactivada}>
    <Icon name={importar ? 'archive' : 'map'} size={20} className="nts-fila-icono" />
    <span className="nts-fila-texto">{importar ? t('Importar mi plan') : t('Itinerario')}</span>
    <span className="nts-fila-espacio" />
    <span className="nts-fila-resumen">{resumen}</span>
    <Icon name="chevron-right" size={18} className="nts-fila-chev" />
  </button>;
}

function useLectura(id: string, total: number) {
  const [lectura, setLectura] = useState<{ items?: ItemPlan[]; status?: number | null }>({});
  useEffect(() => {
    if (!total) return;
    const c = new AbortController();
    setLectura({});
    api.getItinerario(id, c.signal).then(items => {
      if (!c.signal.aborted) setLectura({ items });
    }, err => {
      if (!c.signal.aborted) setLectura({ status: extractApiError(err).status });
    });
    return () => c.abort();
  }, [id, total]);
  return lectura;
}

export function FilaItinerario({ id, resumen, abrir }: {
  id: string; resumen?: { total: number } | null; abrir: () => void;
}) {
  const { idioma, t } = useIdioma();
  const { items, status } = useLectura(id, resumen?.total ?? 0);
  if (!resumen?.total || status === 404 || status === 403 || items?.length === 0) return null;
  return <FilaPlan abrir={abrir} resumen={items ? resumenProximo(items, new Date(), idioma, t) : cantidad(resumen.total, t)} />;
}

export function TituloPlan({ titulo, volver, icono = 'map' }: {
  titulo: string; volver: () => void; icono?: 'map' | 'pin' | 'archivo' | 'controles';
}) {
  const { session } = useAuth();
  return <>
    <AppHeaderBack nombreDePila={primerNombre(session) ?? undefined} onBack={volver} />
    <div className="title-card">
      <FilaDeTitulo icono={icono === 'map' || icono === 'pin' ? undefined : icono} cuadro={icono === 'map' || icono === 'pin'
        ? <span className="title-card-cuadro" aria-hidden="true"><Icon name={icono} size={22} /></span> : undefined}>
        <h1 className="title-card-title">{titulo}</h1>
      </FilaDeTitulo>
    </div>
  </>;
}

const iconos = { transporte: 'arrow-right', alojamiento: 'home', actividad: 'map', otro: 'notas' } as const;
type Visitar = { visitar?: (fecha: string) => void };
export function Dias({ items, lectura = false, visitar }: { items: Actividad[]; lectura?: boolean } & Visitar) {
  const { idioma, t } = useIdioma();
  const hoy = fechaLocal(new Date());
  const grupos = new Map<string, Actividad[]>();
  for (const a of items) {
    if (!grupos.has(a.fecha)) grupos.set(a.fecha, []);
    grupos.get(a.fecha)!.push(a);
  }
  return <>{[...grupos.keys()].sort().map(fecha => {
    const grupo = grupos.get(fecha)!;
    const tramos = lectura ? recorridosDelDia(grupo) : [];
    const primera = grupo.find(a => a.lugar);
    const lugar = primera && lugarVisible(primera);
    const titulo = dia(fecha, idioma) + (lugar ? ' · ' + lugar : '');
    return <section className="vj-card iti-dia" key={fecha} aria-label={titulo}>
      <h2 className="vjc-etiqueta"><time dateTime={fecha}>{titulo}</time>
        {lectura && fecha === hoy && <span className="vjv-chip vjv-chip-ok">{t('Hoy')}</span>}
      </h2>
      {grupo.map((a, i) => <div className="vjc-fila iti-item" key={i}>
        <span className="vjc-nombre iti-hora">{a.hora}</span>
        <Icon name={iconos[a.tipo]} size={18} />
        <div className="vjc-quien">
          <div className="vjc-nombre">{a.titulo}</div>
          <div className="vjc-arroba">
            {[a.lugar !== lugar ? lugarVisible(a) : null, a.notas, a.monto_cents !== null ? formatMoneda(a.monto_cents, a.moneda ?? '').trim() : null]
              .filter(Boolean).join(' · ') || (!a.link && a.tipo !== 'otro' && (a.tipo === 'alojamiento' ? t('Alojamiento') : a.tipo === 'transporte' ? t('Transporte') : t('Actividad')))}
            {a.link && <a className="iti-link" href={a.link} target="_blank" rel="noopener noreferrer">{new URL(a.link).hostname}</a>}
          </div>
        </div>
      </div>)}
      <div className="visita-acciones-dia">
      {tramos.map((href, i) => <a className="btn btn-ghost iti-mapa" key={i} href={href} target="_blank" rel="noopener noreferrer">
        {tramos.length === 1 ? t('Ver en Google Maps') : t('Ver en Google Maps · {0} de {1}', i + 1, tramos.length)}
      </a>)}
      {lectura && visitar && <button className="btn btn-ghost iti-mapa visita-dia" onClick={() => visitar(fecha)}
        aria-label={t('Qué visitar el {0}', diaEnFrase(fecha, idioma))}>{t('Qué visitar')}</button>}
      </div>
    </section>;
  })}</>;
}

export function Itinerario({ id, volver, visitar }: { id: string; volver: () => void } & Visitar) {
  const { t } = useIdioma();
  const { items, status } = useLectura(id, 1);
  useEffect(() => apilarCentinela(volver), [volver]);
  return <>
    <TituloPlan titulo={t('Itinerario')} volver={volver} />
    <div className="scroll vj-scroll iti-scroll">
      {items ? <Dias items={items} lectura visitar={visitar} /> : status === undefined ? <div role="status" className="loading">{t('Cargando…')}</div>
        : <div role="alert" className="state-error">{status === 429
          ? <><strong>{t('Muchos intentos seguidos')}</strong><p>{t('Prueba de nuevo en unos minutos.')}</p></>
          : t('No pude cargar el itinerario.')}</div>}
    </div>
  </>;
}
