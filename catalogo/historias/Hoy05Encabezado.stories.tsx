import { AppHeader, AppHeaderBack, AppHeaderFlow, BubbleTabs, MountedCard } from '../../src/components/AppHeader';
import { Icon } from '../../src/components/Icon';
import { TarjetaDeLink } from '../../src/components/TarjetaDeLink';
import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';
import { TopBar } from '../../src/components/ui';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/05 · Encabezado de pantalla' };

const nada = () => undefined;
const fondo = 'var(--bg)';

export const Hoy = () => (
  <Familia titulo="5 · Encabezado de pantalla" elegida="«Encabezado con saludo» y «Encabezado con flecha»" nota="Lo que hay arriba de cada pantalla. Hoy hay 10 formatos.">
    <Muestra n={1} ancho={414} nombre="Saludo, logo y pestañas" donde="Inicio" decision="D1094, D1127 y D1166" fondo={fondo}>
      <AppHeader
        userName="Ana López"
        saludo
        nombreDePila="Ana"
        alignChrome
        unread={5}
        onBell={nada}
        tabs={<BubbleTabs
          tabs={[{ id: 'pago', label: 'Pago' }, { id: 'estadisticas', label: 'Estadísticas' }, { id: 'viajes', label: 'Viajes' }]}
          active="pago"
          onSelect={nada}
        />}
      />
      <div className="scroll">
        <MountedCard seam="left">
          <div className="launch-pair home-tab-panel home-accesos-mesa">
            <button type="button" className="launch unirse-cabecera unirse" aria-expanded={false}>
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
    <Muestra n={2} ancho={414} nombre="Saludo y logo" donde="Mesas y Configuración" decision="D1094, D1127 y D1166" fondo={fondo}>
      <AppHeader userName="Ana López" nombreDePila="Ana" unread={5} onBell={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="mesa"><h1 className="title-card-title">Mesas</h1></FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={3} ancho={414} nombre="Flecha y logo" donde="El viaje y las pantallas con «Volver»" decision="D1094 y D1166" fondo={fondo}>
      <AppHeaderBack onBack={nada} unread={5} onBell={nada} />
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
    <Muestra n={4} ancho={414} nombre="Flecha y pestañas" donde="Balance del viaje" decision="D261 y D262" fondo={fondo}>
      <AppHeaderBack
        onBack={nada}
        tabs={<BubbleTabs
          tabs={[{ id: 'consumos', label: 'Consumos' }, { id: 'miembros', label: 'Miembros' }]}
          active="consumos"
          onSelect={nada}
        />}
      />
      <div className="scroll">
        <MountedCard seam="left" className="vjb-tarjeta">
          <ul className="vjb-consumos">
            <li>
              <button type="button" className="vjb-consumo">
                <span className="vjv-ticket-icono"><Icon name="coffee" size={22} /></span>
                <span className="vjb-consumo-main">
                  <span className="vjb-consumo-lugar">Café Caribe</span>
                </span>
                <span className="vjb-consumo-monto">$380</span>
              </button>
            </li>
          </ul>
        </MountedCard>
      </div>
    </Muestra>
    <Muestra n={5} ancho={414} nombre="Casita" donde="Tu parte y Compartir la mesa" decision="D1103" fondo={fondo}>
      <AppHeaderFlow onBack={nada} backLabel="Ir a Inicio" backIcon="home" />
      <div className="title-card share-title">
        <FilaDeTitulo icono="compartir">
          <h1 className="title-card-title">Compartir la mesa</h1>
          <div className="title-card-sub">Tacos El Güero · Mesa PA-9910</div>
        </FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={6} ancho={414} nombre="Logo grande y frase" donde="Entrar y Crea tu cuenta" decision="D1279" fondo={fondo}>
      <header className="ingreso-hero">
        <div className="ingreso-lockup">
          <svg className="ingreso-simbolo" viewBox="0 0 76 76" width="38" height="38" role="img" aria-label="Símbolo PayMe">
            <rect className="s-fondo" width="76" height="76" rx="21" />
            <path className="s-navy" d="M18.5 21 L27.5 21 L36.5 38 L27.5 55 L18.5 55 L27.5 38 Z" />
            <path className="s-blanco" d="M39.5 21 L48.5 21 L57.5 38 L48.5 55 L39.5 55 L48.5 38 Z" />
          </svg>
          <div className="ingreso-marca">Pay<span className="t">Me</span></div>
        </div>
        <div className="ingreso-sub">Divide la cuenta con tus amigos, desde donde quieras</div>
      </header>
    </Muestra>
    <Muestra n={7} ancho={414} nombre="Logo chico a la izquierda" donde="Link de invitación a una mesa" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="link-screen">
        <AppHeader compact saludo={false} />
        <TarjetaDeLink
          cuadro={{ icono: 'persona-mas' }}
          titulo="Ana te invitó a su mesa en Tacos El Güero"
          cuerpo="Para ver la mesa y elegir tus platos, necesitas una cuenta de PayMe."
        />
      </div>
    </Muestra>
    <Muestra n={8} ancho={414} nombre="Blanco, flecha en círculo" donde="Cierre de la mesa" decision="Sin decisión encontrada" fondo={fondo}>
      <TopBar title="Cierre completado" onBack={nada} />
    </Muestra>
    <Muestra n={9} ancho={414} nombre="Negro, «← Volver»" donde="Escanear" decision="Sin decisión encontrada">
      <div className="screen camara">
        <div className="camara-arriba" style={{ position: 'static' }}>
          <button type="button" className="camara-volver"><Icon name="arrow-left" size={20} />Volver</button>
          <h1 className="camara-titulo">Escanea el ticket</h1>
          <div className="camara-sub">Ticket completo y con luz</div>
        </div>
      </div>
    </Muestra>
    <Muestra n={10} ancho={414} nombre="Azul degradado, sin logo" donde="Elige tu @usuario y Crear una contraseña nueva" decision="Sin decisión encontrada">
      <div className="login-screen recovery-screen" style={{ minHeight: 0 }}>
        <section className="login-card recovery-card">
          <h1 className="h2">Crear una contraseña nueva</h1>
          <div className="form-error" role="alert">Este link venció o ya se usó. Pide otro.</div>
          <button type="button" className="btn btn-primary">Entrar</button>
        </section>
      </div>
    </Muestra>
  </Familia>
);
