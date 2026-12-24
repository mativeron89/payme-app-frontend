import { useState } from 'react';
import type { Edicion, Renglon } from '../../api/viajesItinerario';
import { useIdioma } from '../../i18n/idioma';
import { relojLocal } from './planHoy';

export function fechaPropuesta(hoy: string, desde?: string | null, hasta?: string | null) {
  return desde && (hoy < desde || (hasta && hoy > hasta)) ? desde : hoy;
}

export function EditarActividad({ item, ocupado, guardar, cancelar, desde, hasta }: {
  desde?: string | null; hasta?: string | null;
  item: Renglon | null; ocupado: boolean; guardar: (campos: Edicion) => void; cancelar: () => void;
}) {
  const { t } = useIdioma();
  const [titulo, titular] = useState(item?.titulo ?? '');
  const [fecha, fechar] = useState(() => item?.fecha ?? fechaPropuesta(relojLocal(new Date()).fecha_local, desde, hasta));
  const [hora, horario] = useState(item?.hora ?? '');
  const [lugar, situar] = useState(item?.lugar ?? '');
  const [notas, anotar] = useState(item?.notas ?? '');
  return <form className="vj-card iti-editor" onSubmit={e => {
    e.preventDefault();
    guardar({ fecha, hora: hora || null, titulo: titulo.trim(), lugar: lugar.trim() || null, notas: notas.trim() || null });
  }}>
    <label>{t('Actividad')}<input className="input" required maxLength={120} value={titulo} onChange={e => titular(e.target.value)} /></label>
    <label>{t('Fecha')}<input className="input" type="date" required value={fecha} onChange={e => fechar(e.target.value)} /></label>
    <label>{t('Hora')}<input className="input" type="time" value={hora} onChange={e => horario(e.target.value)} /></label>
    <label>{t('Ciudad o lugar')}<input className="input" maxLength={120} value={lugar} onChange={e => situar(e.target.value)} /></label>
    <label>{t('Notas')}<textarea className="input" maxLength={500} value={notas} onChange={e => anotar(e.target.value)} /></label>
    <button className="btn btn-navy" disabled={ocupado || !fecha || !titulo.trim()}>{t('Guardar')}</button>
    <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={cancelar}>{t('Cancelar')}</button>
  </form>;
}
