import { AppHeaderBack } from '../../src/components/AppHeader';
import { Icon } from '../../src/components/Icon';
import { TarjetaDeLink } from '../../src/components/TarjetaDeLink';
import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/06 · Burbuja de título con ícono' };

const nada = () => undefined;
const fondo = 'var(--bg)';

export const Hoy = () => (
  <Familia titulo="6 · Burbuja de título con ícono" nota="La tarjeta blanca que monta sobre el encabezado. Hoy hay 8 formatos.">
    <Muestra n={1} ancho={414} nombre="Sólo el nombre" donde="Mesas · en 21 pantallas" decision="D285 y D1180" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="mesa"><h1 className="title-card-title">Mesas</h1></FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={2} ancho={414} nombre="Con renglón gris" donde="Compartir la mesa" decision="D285" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card share-title">
        <FilaDeTitulo icono="compartir">
          <h1 className="title-card-title">Compartir la mesa</h1>
          <div className="title-card-sub">Tacos El Güero · Mesa PA-9910</div>
        </FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={3} ancho={414} nombre="Con barra y engranaje suelto" donde="Tu mesa" decision="D469" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card mesa-selection-title">
        <FilaDeTitulo
          icono="tienda"
          derecha={<button type="button" className="title-card-engranaje" aria-label="Configuración de la mesa">
            <Icon name="settings" size={22} />
          </button>}
        >
          <h1 className="title-card-title title-card-title--con-engranaje">Tu mesa</h1>
          <div className="title-card-sub mesa-selection-context">
            <span className="mesa-selection-context-main">Tacos El Güero</span>
            <strong>cada uno lo suyo</strong>
          </div>
        </FilaDeTitulo>
        <div className="mi-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
          <div className="mi-progress-fill" style={{ width: '0%' }} />
        </div>
        <div className="mi-meta">
          <span className="mi-meta-amt">Elegido $0 de $840</span>
          <span className="mi-count"><Icon name="clock" size={14} /> Vence en 5 h</span>
        </div>
      </div>
    </Muestra>
    <Muestra n={4} ancho={414} nombre="Cuadro verde con letra, engranaje aparte" donde="El viaje, abierto" decision="D255 y D297" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card vjv-titulo-con-engranaje">
        <FilaDeTitulo cuadro={<span className="title-card-cuadro vj-cuadro" style={{ background: '#0F766E' }} aria-hidden="true">C</span>}>
          <h1 className="title-card-title">Cancún 2026</h1>
        </FilaDeTitulo>
        <span className="vjv-titulo-divisor" aria-hidden="true" />
        <button type="button" className="vjv-titulo-engranaje" aria-label="Configuración del viaje">
          <Icon name="settings" size={22} />
        </button>
      </div>
    </Muestra>
    <Muestra n={5} ancho={414} nombre="Con etiqueta de estado" donde="El viaje, esperando pagos" decision="D291" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card">
        <FilaDeTitulo cuadro={<span className="title-card-cuadro vj-cuadro" style={{ background: '#0F766E' }} aria-hidden="true">M</span>}>
          <h1 className="title-card-title">Monterrey fin de semana</h1>
          <div className="title-card-sub">Gasto del grupo $2,250</div>
        </FilaDeTitulo>
        <span className="vjv-chip vjv-chip-info vjv-titulo-chip">Esperando pagos · faltan 2</span>
      </div>
    </Muestra>
    <Muestra n={6} ancho={414} nombre="Con selector de mes" donde="Mis estadísticas" decision="D449" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card est-cabecera">
        <FilaDeTitulo icono="barras"><h1 className="title-card-title">Mis estadísticas</h1></FilaDeTitulo>
        <div className="est-periodo">
          <button type="button" className="est-periodo-boton">
            Octubre
            <Icon name="chevron-down" size={18} className="rest-chev" />
          </button>
          <span className="est-periodo-estado">En curso</span>
        </div>
      </div>
    </Muestra>
    <Muestra n={7} ancho={414} nombre="Con renglón y calendario" donde="Evolución" decision="D449" fondo={fondo}>
      <AppHeaderBack onBack={nada} />
      <div className="title-card est-cabecera">
        <FilaDeTitulo icono="tendencia"><h1 className="title-card-title">Evolución</h1></FilaDeTitulo>
        <p className="est-rango">
          <svg className="est-icono" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 10h16M8 3v4M16 3v4" />
          </svg>
          <span>Mayo a octubre · 6 meses</span>
        </p>
      </div>
    </Muestra>
    <Muestra n={8} ancho={414} nombre="Suelta, arriba del encabezado" donde="Entrar desde el link de una mesa" decision="D374" fondo={fondo}>
      <div className="screen link-alta">
        <TarjetaDeLink
          suelta
          cuadro={{ icono: 'persona-mas' }}
          titulo="Ana te invitó a su mesa en Tacos El Güero"
          cuerpo="Crea tu cuenta o entra para sumarte y elegir tus platos."
        />
      </div>
    </Muestra>
  </Familia>
);
