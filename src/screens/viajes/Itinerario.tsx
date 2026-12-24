import { useAuth } from '../../auth/AuthContext';
import { primerNombre } from '../../utils/identity';
import { useEffect, useState, useRef } from 'react';
import { api } from '../../api';
import { HttpNetworkError } from '../../api/http';
import { actividadesDeHoy, relojLocal } from './planHoy';
import { extractApiError } from '../../api/errors';
import { HojaDeDecision } from '../../components/HojaDeDecision';
import { useToast } from '../../components/ui';
import { EditarActividad } from './EditarActividad';
import type { Actividad, Edicion, Plan, Renglon } from '../../api/viajesItinerario';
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

export function resumenProximo(items: (Actividad & { realizado?: boolean })[], ahora: Date, idioma: Idioma, t: T) {
  const hoy = fechaLocal(ahora);
  const siguiente = new Date(ahora);
  siguiente.setDate(ahora.getDate() + 1);
  const a = actividadesDeHoy(items, relojLocal(ahora)).find(x => !x.realizado)
    ?? items.find(x => x.fecha > hoy);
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

function useLectura(id: string, total: number, version = 0) {
  const [lectura, setLectura] = useState<{ plan?: Plan; status?: number | null }>({});
  useEffect(() => {
    if (!total) return;
    const c = new AbortController();
    setLectura({});
    api.getItinerario(id, c.signal).then(plan => {
      if (!c.signal.aborted) setLectura({ plan });
    }, err => {
      if (!c.signal.aborted) setLectura({ status: extractApiError(err).status });
    });
    return () => c.abort();
  }, [id, total, version]);
  return { ...lectura, setLectura };
}

export function FilaItinerario({ id, resumen, abrir }: {
  id: string; resumen?: { total: number } | null; abrir: () => void;
}) {
  const { idioma, t } = useIdioma();
  const { plan, status } = useLectura(id, resumen?.total ?? 0);
  const items = plan?.items;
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
export function detalleLugar(a: Actividad, cabecera?: string | null) {
  const visible = lugarVisible(a);
  if (!visible || visible === cabecera) return null;
  const sufijo = ', ' + cabecera;
  const sitio = cabecera && visible.endsWith(sufijo) ? visible.slice(0, -sufijo.length) : visible;
  return sitio === a.titulo ? null : sitio;
}

type Acciones = { editar: (item: Renglon) => void; borrar: (item: Renglon) => void; ocupado: boolean };
function esEditable(a: Actividad): a is Renglon {
  return 'puedo_editar' in a && a.puedo_editar === true && 'id' in a;
}
export function Dias({ items, lectura = false, visitar, acciones }: {
  items: Actividad[]; lectura?: boolean; acciones?: Acciones;
} & Visitar) {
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
      {grupo.map((a, i) => {
        const detalle = [detalleLugar(a, lugar), a.notas, a.monto_cents !== null ? formatMoneda(a.monto_cents, a.moneda ?? '').trim() : null]
          .filter(Boolean).join(' · ');
        const tipo = a.tipo === 'alojamiento' ? t('Alojamiento') : a.tipo === 'transporte' ? t('Transporte')
          : a.tipo === 'actividad' ? t('Actividad') : undefined;
        return <div className="vjc-fila iti-item" key={i}>
          <span className="vjc-nombre iti-hora">{a.hora}</span>
          <span className="iti-icono" role={tipo ? 'img' : undefined} aria-label={tipo}><Icon name={iconos[a.tipo]} size={18} /></span>
          <div className="vjc-quien">
            <div className="vjc-nombre">{a.titulo}</div>
            {(detalle || a.link) && <div className="vjc-arroba">
              {detalle}
              {a.link && <a className="iti-link" href={a.link} target="_blank" rel="noopener noreferrer">{new URL(a.link).hostname}</a>}
            </div>}
            {acciones && esEditable(a) && <div className="iti-edicion">
              <button type="button" disabled={acciones.ocupado} onClick={() => acciones.editar(a)}>{t('Editar')}</button>
              <button type="button" disabled={acciones.ocupado} onClick={() => acciones.borrar(a)}>{t('Borrar')}</button>
            </div>}
          </div>
        </div>;
      })}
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

export function altaConfirmada(antes: Renglon[], despues: Renglon[], campos: Edicion) {
  const conocidos = new Set(antes.map(a => a.id));
  return despues.some(a => !conocidos.has(a.id) && a.origen === 'manual' && a.tipo === 'actividad'
    && a.fecha === campos.fecha && a.hora === campos.hora && a.titulo === campos.titulo
    && a.lugar === campos.lugar && a.notas === campos.notas);
}

export function Itinerario({ id, volver, visitar, abierto = false, alCambiar, agregar, desde, hasta }: {
  agregar?: boolean; desde?: string | null; hasta?: string | null;
  id: string; volver: () => void; abierto?: boolean; alCambiar?: () => Promise<void>;
} & Visitar) {
  const { t } = useIdioma();
  const toast = useToast();
  const [version, actualizar] = useState(0);
  const { plan, status, setLectura } = useLectura(id, 1, version);
  const [visible, mostrar] = useState<boolean>();
  const [ocupado, bloquear] = useState(false);
  const [editor, editar] = useState<Renglon | null | undefined>(agregar ? null : undefined);
  const [borrado, borrar] = useState<Renglon>();
  const envio = useRef<AbortController>();
  useEffect(() => () => envio.current?.abort(), []);
  function cancelar() { editar(undefined); borrar(undefined); }
  const enInicio = visible ?? plan?.en_inicio ?? false;
  const editando = abierto && !!plan && editor !== undefined;
  useEffect(() => apilarCentinela(editando ? cancelar : volver), [volver, editando]);
  function terminar(releido?: Plan) {
    cancelar();
    mostrar(undefined);
    if (releido) setLectura({ plan: releido });
    else actualizar(n => n + 1);
    void alCambiar?.();
  }
  async function cambiar(accion: 'preferencia' | 'borrar' | 'guardar', campos?: Edicion) {
    if (!abierto || envio.current || !plan) return;
    const c = envio.current = new AbortController();
    bloquear(true);
    try {
      if (accion === 'preferencia') {
        mostrar(!enInicio);
        await api.planEnInicio(id, !enInicio, c.signal);
        return;
      }
      if (accion === 'borrar' && borrado) await api.borrarActividad(id, borrado.id, c.signal);
      else if (campos) await api.guardarActividad(id, editor?.id ?? null, campos, c.signal);
      if (c.signal.aborted) return;
      terminar();
    } catch (e) {
      if (c.signal.aborted) return;
      if (accion === 'preferencia') mostrar(enInicio);
      borrar(undefined);
      const { status, code } = extractApiError(e);
      if (status === 404 && code === 'itinerario_item_no_encontrado'
        && (accion === 'borrar' || (accion === 'guardar' && editor))) {
        terminar();
        toast(t('Ya no estaba'), { sobreLaBarra: true });
        return;
      }
      // El POST no tiene clave de repetición. Mantener el bloqueo hasta cotejar la lectura.
      if (accion === 'guardar' && editor === null && campos
        && (e instanceof HttpNetworkError || (e instanceof DOMException && e.name === 'AbortError'))) {
        const actual = await api.getItinerario(id, c.signal).catch(() => null);
        if (c.signal.aborted) return;
        if (actual) {
          if (altaConfirmada(plan.items, actual.items, campos)) {
            terminar(actual);
            return;
          }
          setLectura({ plan: actual });
        }
      }
      toast(status === 403 && code === 'itinerario_item_ajeno' ? t('No puedes cambiar esta actividad.')
        : status === 409 && code === 'viaje_closed' ? t('Este viaje ya se cerró.')
        : t('No pude guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
    } finally {
      envio.current = undefined;
      if (!c.signal.aborted) bloquear(false);
    }
  }
  return <>
    <TituloPlan titulo={editando ? editor ? t('Editar actividad') : t('Agregar actividad') : t('Itinerario')}
      volver={editando ? cancelar : volver} />
    <div className="scroll vj-scroll iti-scroll" key={editando ? 'editar' : 'plan'}>
      {editando ? <EditarActividad item={editor} desde={desde} hasta={hasta} ocupado={ocupado} cancelar={cancelar} guardar={a => void cambiar('guardar', a)} />
        : plan ? <>
          {abierto && <div className="vj-card iti-ajustes">
            <label>{t('Mostrar en Inicio')}
              <input type="checkbox" role="switch" checked={enInicio} disabled={ocupado} onChange={() => void cambiar('preferencia')} />
            </label>
            <button className="btn btn-ghost" disabled={ocupado} onClick={() => editar(null)}>{t('Agregar actividad')}</button>
          </div>}
          <Dias items={plan.items} lectura visitar={visitar} acciones={abierto ? { editar, borrar, ocupado } : undefined} />
        </> : status === undefined ? <div role="status" className="loading">{t('Cargando…')}</div>
        : <div role="alert" className="state-error">{status === 429
          ? <><strong>{t('Muchos intentos seguidos')}</strong><p>{t('Prueba de nuevo en unos minutos.')}</p></>
          : t('No pude cargar el itinerario.')}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => actualizar(n => n + 1)}>
            {t('Reintentar')}
          </button>
        </div>}
    </div>
    {abierto && borrado && <HojaDeDecision titulo={t('¿Borrar «{0}»?', borrado.titulo)}
      detalle={t('Esta actividad se borra para todo el grupo.')} cancelar={t('Cancelar')} onCancelar={cancelar}>
      <button className="btn btn-ghost btn-texto-peligro" disabled={ocupado} onClick={() => void cambiar('borrar')}>{t('Borrar')}</button>
    </HojaDeDecision>}
  </>;
}
