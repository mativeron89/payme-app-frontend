import { useEffect, useRef, useState } from 'react';
import { falloManual, type ItemPlan } from '../../api/viajesItinerario';
import type { DetalleViaje } from '../../api/viajes';
import type { Parada } from '../../api/viajesQueVisitar';
import { HojaDeDecision } from '../../components/HojaDeDecision';
import { Icon } from '../../components/Icon';
import { useIdioma } from '../../i18n/idioma';
import { dia, diaEnFrase } from './Itinerario';
import { diasDelPlan, sumarEnOrden } from './planVisita';

export interface Destino {
  viaje: DetalleViaje;
  fecha: string | null;
  items: ItemPlan[];
  alGuardar: () => Promise<void>;
  verPlan: () => void;
}

export function AgregarVisita({ destino, paradas, ciudad, bloquear }: {
  destino: Destino; paradas: Parada[]; ciudad: string; bloquear: (valor: boolean) => void;
}) {
  const { viaje, fecha, items, alGuardar, verPlan } = destino;
  const { idioma, t } = useIdioma();
  const [hoja, abrir] = useState(false);
  const [elegida, elegir] = useState(fecha ?? '');
  const [hechas, contar] = useState(0);
  const [estado, cambiar] = useState<'inicio' | 'alta' | 'listo' | ReturnType<typeof falloManual>>('inicio');
  const envio = useRef<AbortController | null>(null);
  useEffect(() => () => envio.current?.abort(), []);
  const ver = useRef<HTMLButtonElement>(null);
  const aviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (estado === 'listo') ver.current?.focus();
    else if (estado !== 'inicio') aviso.current?.focus();
  }, [estado]);
  const total = paradas.length;
  const dias = diasDelPlan(viaje.fecha_desde, viaje.fecha_hasta, items);
  if (fecha && !dias.includes(fecha)) dias.push(fecha);
  const actual = elegida || dias[0] || '';
  const nombre = actual && diaEnFrase(actual, idioma);
  const ocupado = estado === 'alta';
  const parcial = estado === 'parcial';

  async function sumar() {
    if (!actual || envio.current) return;
    const c = new AbortController();
    envio.current = c;
    elegir(actual);
    cambiar('alta');
    bloquear(true);
    try {
      await sumarEnOrden(viaje.id, actual, paradas, ciudad, parcial, c.signal, contar);
      if (!c.signal.aborted) { cambiar('listo'); abrir(false); }
    } catch (e) {
      if (c.signal.aborted) return;
      const fallo = falloManual(e);
      cambiar(fallo);
      if (fallo !== 'parcial') abrir(false);
    } finally {
      if (!c.signal.aborted) {
        envio.current = null;
        bloquear(false);
        void alGuardar();
      }
    }
  }

  if (estado === 'listo') return <div className="vj-card visita-listo" role="status">
    <button className="nts-fila" disabled><Icon name="check-circle" />{t('Agregado al {0}', nombre)}</button>
    <button ref={ver} className="btn btn-ghost" onClick={verPlan}>{t('Ver itinerario')}</button>
  </div>;
  if (viaje.estado !== 'abierto' || estado === 'viaje_closed') return <p ref={aviso} tabIndex={-1} className="visita-nota" role="status">
    {t('Este viaje ya no admite cambios en el itinerario.')}</p>;
  if (estado === 'viaje_not_creator' || estado === 'itinerario_lleno') return <p ref={aviso} tabIndex={-1} className="visita-nota" role="status">
    {estado === 'viaje_not_creator' ? t('Sólo quien creó el viaje puede agregarlo al itinerario.')
      : t('El itinerario ya tiene 300 actividades. No caben más.')}</p>;
  const detalle = parcial ? t('Agregué {0} de {1} al {2}. Prueba de nuevo para sumar las que faltan.', hechas, total, nombre)
    : total === 1 ? t('Se suma 1 actividad al día que elijas. Lo que ya tienes no cambia.')
      : t('Se suman {0} actividades al día que elijas. Lo que ya tienes no cambia.', total);
  return <>
    <button className="nts-fila visita-agregar" onClick={() => abrir(true)}>
      <Icon name="plus" size={20} />{parcial ? t('Sumar las que faltan') : t('Agregar al itinerario')}
      <span className="nts-fila-espacio" /><Icon name="chevron-right" size={18} />
    </button>
    {hoja && <HojaDeDecision titulo={parcial ? t('No pude agregar todo') : t('Agregar al itinerario')}
      detalle={detalle} cancelar={t('Cancelar')} onCancelar={() => {
        if (envio.current) {
          envio.current.abort();
          envio.current = null;
          cambiar('parcial');
          bloquear(false);
          void alGuardar();
        }
        abrir(false);
      }}>
      {!parcial && <label className="visita-fecha">{t('Día')}
        {dias.length ? <select className="input vjc-input" value={actual} disabled={ocupado} onChange={e => elegir(e.target.value)}>
          {dias.map(f => <option value={f} key={f}>{dia(f, idioma)}</option>)}
        </select> : <input className="input vjc-input" type="date" disabled={ocupado} value={actual} onChange={e => elegir(e.target.value)} />}
      </label>}
      <button className="btn btn-navy" disabled={!actual || ocupado} onClick={sumar}>
        {ocupado ? <span role="status">{t('Agregando {0} de {1}…', Math.min(hechas + 1, total), total)}</span>
          : parcial ? t('Sumar las que faltan') : t('Agregar')}
      </button>
    </HojaDeDecision>}
  </>;
}
