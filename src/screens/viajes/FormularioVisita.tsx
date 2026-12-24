import { Icon } from '../../components/Icon';
import { useIdioma } from '../../i18n/idioma';
import { modos, momentos, temas, type Busqueda } from '../../api/viajesQueVisitar';

import type { T } from './viajesView';

export type EstadoPosicion = 'ciudad' | 'pidiendo' | 'lista' | 'negada' | 'sin-senal' | 'rechazada' | null;

export const etiquetasVisita = (t: T) => ({
  manana: t('Mañana'), tarde: t('Tarde'), todo_el_dia: t('Todo el día'),
  a_pie: t('A pie'), transporte: t('Transporte público'), auto: t('Auto'),
  comida: t('Gastronomía'), museos: t('Museos'), naturaleza: t('Naturaleza'), playa: t('Playa'),
  historia: t('Historia'), compras: t('Compras'), vida_nocturna: t('Vida nocturna'), para_ninos: t('Para niños'),
});

function Chip({ texto, marcado, elegir }: { texto: string; marcado: boolean; elegir: () => void }) {
  return <button type="button" className="visita-chip" aria-pressed={marcado} onClick={elegir}>
    {marcado && <Icon name="check" size={16} />}<span>{texto}</span>
  </button>;
}

export function usaUbicacion(estado: EstadoPosicion) {
  return estado === 'pidiendo' || estado === 'lista';
}

function Ubicacion({ estado, elegir }: { estado: EstadoPosicion; elegir: (actual: boolean) => void }) {
  const { t } = useIdioma();
  const actual = usaUbicacion(estado);
  return <div className="visita-ubicacion">
    <h2 className="vjc-etiqueta" id="visita-donde">{t('¿Dónde?')}</h2>
    <div role="radiogroup" aria-labelledby="visita-donde" className="visita-opciones">
      <label>
        <input type="radio" name="visita-donde" checked={actual} onChange={() => elegir(true)} />
        {t('Mi ubicación actual')}
      </label>
      <label>
        <input type="radio" name="visita-donde" checked={!actual} onChange={() => elegir(false)} />
        {t('Otra ciudad o zona')}
      </label>
    </div>
    <div aria-live="polite">
      {estado === 'pidiendo' && <p>{t('Buscando dónde estás…')}</p>}
      {actual && <p>{t('Uso tu ubicación sólo para armar este recorrido. PayMe no la guarda.')}</p>}
      {estado === 'rechazada' && <p>{t('No pude usar tu ubicación. Escribe la ciudad.')}</p>}
      {estado === 'negada' && <p>{t('No tengo tu ubicación. Escribe la ciudad.')} {t('Para usar tu ubicación, permítela en tu navegador.')}</p>}
      {estado === 'sin-senal' && <p>{t('No pude saber dónde estás. Escribe la ciudad.')}</p>}
    </div>
  </div>;
}

export function FormularioVisita({ datos, editar, pais, estado, elegir }: {
  datos: Busqueda; editar: (campos: Partial<Busqueda>) => void; pais: string;
  estado: EstadoPosicion; elegir: (actual: boolean) => void;
}) {
  const { t } = useIdioma();
  const { intereses } = datos;
  const etiquetas = etiquetasVisita(t);
  return <>
    <section className="vj-card">
      {estado ? <Ubicacion estado={estado} elegir={elegir} />
        : <label className="vjc-etiqueta" htmlFor="visita-ciudad">{t('¿Dónde?')}</label>}
      {!usaUbicacion(estado) && <>
        <input id="visita-ciudad" className="input vjc-input" autoComplete="off" aria-describedby="visita-ayuda"
          aria-label={estado ? t('Ciudad o zona') : undefined} placeholder={t('Ciudad o zona')} value={datos.ciudad}
          onChange={e => editar({ ciudad: Array.from(e.target.value).slice(0, 80).join('') })} />
        <p id="visita-ayuda" className="visita-nota">{pais && t('Viaje a {0}', pais) + '. '}
          {t('Una ciudad o un barrio. No escribas direcciones ni datos personales.')}</p>
      </>}
    </section>
    <section className="vj-card" aria-labelledby="visita-cuando">
      <h2 className="vjc-etiqueta" id="visita-cuando">{t('¿Cuándo?')}</h2>
      <div className="visita-chips">{momentos.map(momento => <Chip key={momento} texto={etiquetas[momento]}
        marcado={datos.momento === momento} elegir={() => editar({ momento })} />)}</div>
    </section>
    <section className="vj-card" aria-labelledby="visita-como">
      <h2 className="vjc-etiqueta" id="visita-como">{t('¿Cómo te mueves?')}</h2>
      <div className="visita-chips visita-modos">{modos.map(como => <Chip key={como} texto={etiquetas[como]}
        marcado={datos.como === como} elegir={() => editar({ como })} />)}</div>
    </section>
    <section className="vj-card" aria-labelledby="visita-temas">
      <h2 className="vjc-etiqueta" id="visita-temas">{t('Qué te interesa')}</h2>
      <div className="visita-chips visita-temas">{temas.map(tema => <Chip key={tema} texto={etiquetas[tema]}
        marcado={intereses.includes(tema)} elegir={() => editar({ intereses: intereses.includes(tema)
          ? intereses.filter(x => x !== tema) : [...intereses, tema] })} />)}</div>
      <p className="visita-nota">{t('Si no eliges nada, te muestro lo más conocido.')}</p>
    </section>
  </>;
}
