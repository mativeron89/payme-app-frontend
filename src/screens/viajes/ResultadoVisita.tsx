import { Icon } from '../../components/Icon';
import { useIdioma } from '../../i18n/idioma';
import type { EstadoViaje } from '../../api/viajes';
import type { Fallo, Parada, Recorrido } from '../../api/viajesQueVisitar';
import { AgregarVisita, type Destino } from './AgregarVisita';
import { horaCupo, nombrePais } from './planVisita';

export function FilaVisita({ estado, pais, abrir }: { estado: EstadoViaje; pais: string | null; abrir: () => void }) {
  const { t, idioma } = useIdioma();
  if (estado === 'cerrado') return null;
  return <button className="nts-fila visita-fila" onClick={abrir}>
    <Icon name="pin" size={20} className="nts-fila-icono" />{t('Qué visitar')}
    <span className="nts-fila-espacio" /><span className="nts-fila-resumen">{nombrePais(pais, idioma)}</span>
    <Icon name="chevron-right" size={18} className="nts-fila-chev" />
  </button>;
}

const buscar = (texto: string) => !texto ? 'https://www.google.com/maps/' : 'https://www.google.com/maps/search/?api=1&query='
  + encodeURIComponent(texto.replace(/\p{Surrogate}/gu, '\uFFFD'));

export function Paradas({ paradas, ciudad, tramos, quitar }: {
  paradas: Parada[]; ciudad: string; tramos: string[]; quitar: (i: number) => void;
}) {
  const { t } = useIdioma();
  const minutos = paradas.reduce((n, p) => n + p.minutos, 0);
  return <>
    <div className="visita-duracion">
      <h2 tabIndex={-1} className="vj-seccion">{paradas.length === 1 ? t('1 parada') : t('{0} paradas', paradas.length)}
        {' · '}{minutos < 90 ? t('{0} min de visita', minutos) : t('unas {0} h de visita', Math.round(minutos / 60))}</h2>
      <p className="visita-nota">{t('No incluye los traslados.')}</p>
    </div>
    <ol role="list" className="vj-card visita-lista">
      {paradas.map(({ nombre, porque, minutos }, i) => <li key={i}>
        <span className="visita-numero" aria-hidden="true">{i + 1}</span>
        <div>
          <a target="_blank" rel="noopener noreferrer" href={buscar(nombre + ', ' + ciudad)}
            aria-label={t('{0}, ver en Google Maps', nombre)}>{nombre} <span aria-hidden="true">↗</span></a>
          <p>{porque}</p>
          <span className="visita-tiempo"><Icon name="clock" size={14} />{t('Visita de {0} min', minutos)}</span>
        </div>
        {paradas.length > 1 && <button aria-label={t('Quitar {0}', nombre)} onClick={() => quitar(i)}>
          <Icon name="x" size={18} /></button>}
        {tramos[i] && <a className="visita-tramo" href={tramos[i]} target="_blank" rel="noopener noreferrer"
          aria-label={t('Cómo llegar de {0} a {1} en transporte público', nombre, paradas[i + 1]!.nombre)}>
          <Icon name="map" size={18} />{t('Cómo llegar')}<span aria-hidden="true">↗</span>
        </a>}
      </li>)}
    </ol>
  </>;
}

export function PieMapa({ tramos }: { tramos: string[] }) {
  const { t } = useIdioma();
  if (!tramos.length) return null;
  return <div className="vj-pie visita-mapas">
    {tramos.map((href, i) => <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="btn btn-navy">
      <Icon name="map" size={20} />
      {tramos.length === 1 ? t('Ver en Google Maps') : t('Ver en Google Maps · {0} de {1}', i + 1, tramos.length)}
    </a>)}
  </div>;
}

export function ResultadoVisita({ recorrido, tramos, ciudad, conPunto, quitar, otra, destino, agotado, bloquear }: {
  recorrido: Recorrido; tramos: string[]; ciudad: string; conPunto: boolean; quitar: (i: number) => void; otra: () => void;
  destino: Destino; agotado: boolean; bloquear: (valor: boolean) => void;
}) {
  const { t, idioma } = useIdioma();
  const { paradas, restantes_hoy: n, renueva_en } = recorrido;
  return <>
    {agotado && <div tabIndex={-1} role="alert" className="state-warn"><strong>{t('Llegaste al límite de hoy')}</strong>
      <p>{t('Ya pediste todos los recorridos de hoy. Este sigue disponible.')}</p></div>}
    <Paradas tramos={tramos} paradas={paradas} ciudad={ciudad} quitar={quitar} />
    <AgregarVisita paradas={paradas} ciudad={ciudad} destino={destino} bloquear={bloquear} />
    <button className="nts-fila visita-otra" onClick={otra} disabled={!n} aria-disabled={!n}>
      <Icon name="refresh" size={20} />{t('Otra sugerencia')}<span className="nts-fila-espacio" />
      {n > 0 && <span className="nts-fila-resumen">{n === 1 ? t('Queda 1 hoy') : t('Quedan {0} hoy', n)}</span>}
      {n > 0 && <Icon name="chevron-right" size={18} />}
    </button>
    {!n && <p className="visita-nota">{horaCupo(renueva_en, idioma, t)}</p>}
    {conPunto && <p className="visita-fuentes">
      <span lang="en">Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> · </span>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
        {t('© colaboradores de OpenStreetMap')}
      </a>
    </p>}
  </>;
}

export function ErrorVisita({ fallo, ciudad, cambiar, volver, repetir }: {
  fallo: Fallo; ciudad: string; cambiar: () => void; volver: () => void; repetir: () => void;
}) {
  const { t, idioma } = useIdioma();
  const tipo = fallo.tipo;
  if (tipo === 'sesion') return null;
  const mapa = tipo === 'cupo' || tipo === 'apagado';
  const [titulo, detalle] = {
    cupo: [t('Llegaste al límite de hoy'), t('Ya pediste todos los recorridos de hoy.')],
    apagado: [t('No puedo armar recorridos por ahora'), t('Prueba de nuevo más tarde. Mientras, puedes buscar en Google Maps.')],
    sinLugares: [t('No encontramos lugares cerca'), t('Prueba con otra forma de moverte o elige otra ciudad o zona.')],
    viaje: [t('No pude abrir este viaje'), t('Es posible que ya no tengas acceso.')],
    limite: [t('Muchos intentos seguidos'), t('Prueba de nuevo en unos minutos.')],
    tiempo: [t('No pude armar el recorrido'), t('Tardó demasiado. Prueba otra vez en un momento.')],
    red: [t('Sin conexión'), t('Conéctate a internet para pedir ideas.')],
    invalida: [t('No pude armar el recorrido'), t('Prueba con una ciudad o zona más conocida, o intenta otra vez.')],
    generico: [t('No pude armar el recorrido'), t('Algo falló de nuestro lado. Prueba otra vez en un momento.')],
  }[tipo];
  return <div tabIndex={-1} role="alert" className={'visita-error ' + (mapa || tipo === 'sinLugares' ? 'state-warn' : 'state-error')}>
    <strong>{titulo}</strong><p>{detalle} {fallo.tipo === 'cupo' && horaCupo(fallo.renueva, idioma, t)}</p>
    {mapa ? <a href={buscar(ciudad)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">{t('Buscar en Google Maps')}</a>
      : tipo === 'viaje' ? <button className="btn btn-ghost" onClick={volver}>{t('Volver')}</button>
      : tipo !== 'limite' && tipo !== 'sinLugares' && <button className="btn btn-ghost" onClick={repetir}>{t('Reintentar')}</button>}
    {(tipo === 'invalida' || tipo === 'sinLugares') && <button className="btn btn-ghost" onClick={cambiar}>{t('Cambiar búsqueda')}</button>}
  </div>;
}
