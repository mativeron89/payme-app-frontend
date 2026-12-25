import { AppHeader, BubbleTabs, MountedCard } from '../../src/components/AppHeader';
import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/08 · Pestañas' };

const nada = () => undefined;

export const Hoy = () => (
  <Familia titulo="8 · Pestañas" nota="Elegir una opción entre varias. Hoy hay 5 formatos.">
    <Muestra n={1} ancho={414} nombre="Solapa pegada a la tarjeta" donde="Inicio, Amigos y Balance del viaje" decision="D283 y D299" fondo="var(--bg)">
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
    <Muestra n={2} nombre="Dos burbujas, borde turquesa" donde="Invitar amigos a la mesa · Amigos o Grupos" decision="Sin decisión encontrada">
      <div className="inv-panel">
        <div className="inv-kind-tabs" role="tablist" aria-label="Elegir a quién invitar">
          <button type="button" role="tab" aria-selected className="inv-kind-tab on">
            <Icon name="users" size={20} aria-hidden="true" />
            Amigos
          </button>
          <button type="button" role="tab" aria-selected={false} className="inv-kind-tab">
            <Icon name="users-group" size={20} aria-hidden="true" />
            Grupos
          </button>
        </div>
      </div>
    </Muestra>
    <Muestra n={3} nombre="Barra, elegida en azul" donde="Qué comes · Platos, Ingredientes y Momento" decision="D449" fondo="var(--bg)">
      <div className="est-scroll">
        <div className="est-pestanas-caja">
          <div className="est-pestanas" role="tablist" aria-label="Qué comes">
            <button type="button" role="tab" aria-selected className="est-pestana on">Platos</button>
            <button type="button" role="tab" aria-selected={false} className="est-pestana">Ingredientes</button>
            <button type="button" role="tab" aria-selected={false} className="est-pestana">Momento</button>
          </div>
        </div>
      </div>
    </Muestra>
    <Muestra n={4} nombre="Barra chica (ES / EN)" donde="Configuración · Idioma" decision="Sin decisión encontrada">
      <div className="config-screen">
        <section className="card config-card">
          <div className="list-row" style={{ cursor: 'default' }}>
            <span><Icon name="globe" size={16} /></span>
            <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>Idioma</div>
            <div className="lang-switch" role="group" aria-label="Idioma">
              <button type="button" className="lang-btn lang-btn-on" aria-pressed>ES</button>
              <button type="button" className="lang-btn" aria-pressed={false}>EN</button>
            </div>
          </div>
        </section>
      </div>
    </Muestra>
    <Muestra n={5} nombre="Barra, elegida en turquesa" donde="Tu mesa · cuánto de un plato" decision="Sin decisión encontrada">
      <div className="mesa-selection-scroll">
        <div className="card qc-lista">
          <div className="qc-renglon">
            <div className="qc-porciones">
              <div className="qc-selector" role="radiogroup" aria-label="Porción de Tiramisú">
                <button type="button" role="radio" aria-checked className="qc-opcion on">Entero</button>
                <button type="button" role="radio" aria-checked={false} className="qc-opcion">½</button>
                <button type="button" role="radio" aria-checked={false} className="qc-opcion">⅓</button>
                <button type="button" role="radio" aria-checked={false} className="qc-opcion">¼</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Muestra>
  </Familia>
);
