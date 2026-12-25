import { AppHeader, BubbleTabs, Launcher, MountedCard } from '../../src/components/AppHeader';
import { Icon } from '../../src/components/Icon';
import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/1 · Elegido por Mati/Encabezado con saludo' };

const nada = () => undefined;

export const Elegido = () => (
  <Familia
    titulo="Encabezado con saludo"
    nota="Saludo, logo al centro y campana. Mati: «únicamente en Inicio, Mesas, Amigos y Mas» (D1166, con D1094 y D1127). Es el encabezado de la app, sin copiar."
  >
    <Muestra n={1} nombre="Con pestañas" donde="Inicio" decision="D1166" ancho={414}>
      <AppHeader
        userName="Ana" saludo nombreDePila="Ana" alignChrome unread={2} onBell={nada}
        tabs={<BubbleTabs
          tabs={[{ id: 'cuenta', label: 'Pago' }, { id: 'estadisticas', label: 'Estadísticas' }, { id: 'viajes', label: 'Viajes' }]}
          active="cuenta" onSelect={nada}
        />}
      />
      <div className="scroll">
        <MountedCard seam="left">
          <div className="launch-pair home-tab-panel home-accesos-mesa">
            <button type="button" className="launch unirse-cabecera unirse">
              <span className="launch-ico" aria-hidden="true"><Icon name="hash" size={22} /></span>
              <span className="launch-label">Unirme con código</span>
            </button>
            <button type="button" className="launch unirse-cabecera unirse-qr">
              <span className="launch-ico" aria-hidden="true"><Icon name="qr" size={22} /></span>
              <span className="launch-label">Unirme con QR</span>
            </button>
          </div>
        </MountedCard>
      </div>
    </Muestra>
    <Muestra n={2} nombre="Con pestañas" donde="Amigos" decision="D1166" ancho={414}>
      <AppHeader
        userName="Ana" nombreDePila="Ana" alignChrome onBell={nada}
        tabs={<div className="social-pestanas">
          <BubbleTabs
            tabs={[{ id: 'amigos', label: 'Amigos' }, { id: 'grupos', label: 'Grupos' }, { id: 'solicitudes', label: 'Solicitudes', badge: 2 }]}
            active="amigos" onSelect={nada}
          />
        </div>}
      />
      <div className="scroll">
        <MountedCard seam="left">
          <div className="launch-stack">
            <Launcher icon="users" label="Nuevo amigo" onClick={nada} />
          </div>
        </MountedCard>
      </div>
    </Muestra>
    <Muestra n={3} nombre="Sin pestañas" donde="Mesas" decision="D1127 y D1166" ancho={414}>
      <AppHeader userName="Ana" nombreDePila="Ana" onBell={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="mesa">
          <h1 className="title-card-title">Mesas</h1>
        </FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={4} nombre="Sin pestañas" donde="Más" decision="D1127 y D1166" ancho={414}>
      <AppHeader userName="Ana" nombreDePila="Ana" onBell={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="engranaje">
          <h1 className="title-card-title">Configuración</h1>
        </FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={5} nombre="Con un nombre largo" donde="Mesas" decision="D1063: el logo queda al centro" ancho={344}>
      <AppHeader userName="Maximiliano" nombreDePila="Maximiliano" unread={12} onBell={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="mesa">
          <h1 className="title-card-title">Mesas</h1>
        </FilaDeTitulo>
      </div>
    </Muestra>
  </Familia>
);
