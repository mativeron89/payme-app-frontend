import { Icon } from '../../src/components/Icon';
import { Avatar } from '../../src/components/ui';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/09 · Fila de lista' };

const fondo = 'var(--bg)';

export const Hoy = () => (
  <Familia titulo="9 · Fila de lista" nota="El renglón de una lista. Hoy hay 14 formatos.">
    <Muestra n={1} nombre="Ícono, nombre y flecha larga" donde="Configuración · Notificaciones" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="config-screen">
        <section className="card config-card">
          <button type="button" className="list-row">
            <span><Icon name="bell" size={16} /></span>
            <div style={{ flex: 1, fontSize: 'inherit', fontWeight: 600 }}>Notificaciones</div>
            <span aria-hidden="true" style={{ color: 'var(--navy)', lineHeight: 0 }}>
              <Icon name="arrow-right" size={16} />
            </span>
          </button>
        </section>
      </div>
    </Muestra>
    <Muestra n={2} nombre="Tarjeta suelta, letra turquesa" donde="El viaje · Itinerario y Notas" decision="D290" fondo={fondo}>
      <button type="button" className="nts-fila iti-fila">
        <Icon name="map" size={20} className="nts-fila-icono" />
        <span className="nts-fila-texto">Itinerario</span>
        <span className="nts-fila-espacio" />
        <span className="nts-fila-resumen">Hoy 11:10 · Cenote Ik Kil</span>
        <Icon name="chevron-right" size={18} className="nts-fila-chev" />
      </button>
    </Muestra>
    <Muestra n={3} nombre="Nombre, dato y flecha abajo" donde="Configuración del viaje · Destino y moneda" decision="D255" fondo={fondo}>
      <section className="vj-card vjcfg-viaje">
        <ul className="vjcfg-filas">
          <li>
            <button type="button" className="vjcfg-fila" aria-expanded={false}>
              <span className="vjcfg-fila-rotulo">Destino y moneda</span>
              <span className="vjcfg-fila-valor">MXN</span>
              <Icon name="chevron-down" size={18} className="vjcfg-chev" />
            </button>
          </li>
        </ul>
      </section>
    </Muestra>
    <Muestra n={4} nombre="Dato turquesa con flechita pegada" donde="Crear viaje · ¿A dónde van?" decision="Sin decisión encontrada" fondo={fondo}>
      <section className="vj-card">
        <h2 className="vjc-etiqueta">Destino</h2>
        <button type="button" className="vjm-opcion">
          <span>¿A dónde van?</span>
          <strong>Elige un país ›</strong>
        </button>
      </section>
    </Muestra>
    <Muestra n={5} nombre="Mesa en tarjeta suelta" donde="Mesas · arriba, una mesa; abajo, un pago del historial" decision="D1062" fondo={fondo}>
      <section className="tus-mesas" aria-label="Tus mesas">
        <div className="hist-item tu-mesa fila-ticket-item">
          <div className="fila-ticket-cuerpo">
            <button type="button" className="fila-ticket">
              <span className="fila-ticket-columna" aria-hidden="true"><Icon name="taco" size={26} /></span>
              <span className="fila-ticket-main">
                <span className="fila-ticket-nombre">Tacos El Güero</span>
              </span>
              <span className="fila-ticket-monto-col">
                <span className="fila-ticket-monto">$450</span>
              </span>
              <Icon name="chevron-right" size={20} className="fila-ticket-flecha" />
            </button>
          </div>
        </div>
        <div className="hist-item">
          <button type="button" className="hist-row" aria-expanded={false}>
            <span aria-hidden="true"><Icon name="taco" size={22} /></span>
            <div className="hist-main">
              <div className="hist-rest">Tacos El Güero</div>
              <div className="hist-meta">12 oct · Cena</div>
            </div>
            <div className="hist-amt">$450</div>
            <span className="hist-chevron" aria-hidden="true"><Icon name="chevron-down" size={20} /></span>
          </button>
        </div>
      </section>
    </Muestra>
    <Muestra n={6} nombre="Persona, sin flecha" donde="Amigos" decision="D944" fondo={fondo}>
      <div className="card">
        <div className="friend-row" style={{ cursor: 'default' }}>
          <Avatar name="Leo Paz" />
          <div className="fr-name">
            <div className="n">Leo Paz</div>
          </div>
        </div>
      </div>
    </Muestra>
    <Muestra n={7} nombre="Persona con botón" donde="Invitar amigos a la mesa" decision="D968" fondo={fondo}>
      <div className="card">
        <div className="inv-row">
          <Avatar name="Sofía Fernández" variant="marca" />
          <div className="fr-name">
            <div className="n">Sofía Fernández</div>
          </div>
          <button type="button" className="btn btn-sm btn-fit btn-outline">Invitar</button>
        </div>
      </div>
    </Muestra>
    <Muestra n={8} nombre="Emoji y flecha casi invisible" donde="Amigos · Grupos" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="card">
        <button type="button" className="list-row">
          <div className="group-ico" aria-hidden="true">👨‍👩‍👧</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 'var(--fs-legacy-base)', fontWeight: 600 }}>Familia</div>
            <div className="caption">2 miembros</div>
          </div>
          <span style={{ color: 'var(--gray-b)' }}>→</span>
        </button>
      </div>
    </Muestra>
    <Muestra n={9} nombre="Plato con círculo" donde="Tu mesa · un plato" decision="D240" fondo={fondo}>
      <div className="mesa-selection-scroll">
        <div className="card qc-lista">
          <div className="qc-renglon">
            <button type="button" className="qc-fila qc-libre" data-estado="libre" aria-pressed={false}>
              <span className="qc-circulo" aria-hidden="true" />
              <span className="qc-titulo"><span className="qc-nombre">Risotto ai Funghi</span></span>
              <span className="qc-precio">$220</span>
            </button>
          </div>
        </div>
      </div>
    </Muestra>
    <Muestra n={10} nombre="Plato con cantidad" donde="Revisa el ticket · un renglón" decision="D240" fondo="var(--surface)">
      <div className="tk-list">
        <div className="tk-row">
          <span className="tk-qty">2</span>
          <span className="tk-name">
            <span>Tiramisú</span>
            <small className="tk-precio-unitario">2 × $70</small>
          </span>
          <span className="tk-price">$140</span>
        </div>
      </div>
    </Muestra>
    <Muestra n={11} nombre="Cuadro celeste e importe" donde="Balance del viaje · Consumos" decision="D262" fondo="var(--surface)">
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
    </Muestra>
    <Muestra n={12} nombre="Hora, mapa y lugar" donde="Itinerario del viaje · una actividad" decision="D1229" fondo={fondo}>
      <section className="vj-card iti-dia">
        <h2 className="vjc-etiqueta">Lunes 12 de octubre</h2>
        <div className="vjc-fila iti-item">
          <span className="vjc-nombre iti-hora">09:30</span>
          <span className="iti-icono"><Icon name="map" size={18} /></span>
          <div className="vjc-quien">
            <div className="vjc-nombre">Mercado de Brisalta</div>
            <div className="vjc-arroba">15 min</div>
          </div>
        </div>
      </section>
    </Muestra>
    <Muestra n={13} nombre="Cantidad, importe y flecha" donde="Qué comes · Platos" decision="D449" fondo={fondo}>
      <div className="est-scroll">
        <ul className="est-panel est-platos" role="list">
          <li className="est-plato">
            <button type="button" className="est-plato-fila" aria-expanded={false}>
              <span className="est-plato-nombre">Tiramisú</span>
              <span className="est-plato-veces">3 veces</span>
              <span className="est-plato-monto">$393.33</span>
              <Icon name="chevron-down" size={18} className="rest-chev" />
            </button>
          </li>
        </ul>
      </div>
    </Muestra>
    <Muestra n={14} nombre="Aviso con punto y tacho" donde="Avisos · un aviso sin leer" decision="D178" fondo={fondo}>
      <div className="aviso-row aviso-row--sin-leer">
        <div className="aviso-row-top">
          <button type="button" className="aviso-row-main aviso-row-link">
            <span className="aviso-icono">
              <Icon name="users" size={20} />
              <span className="aviso-dot" />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="aviso-title unread"><strong>Sofía</strong> te invitó al viaje Mazatlán diciembre.</div>
              <div className="aviso-time">18–22 dic · 2 personas · hace 5 min</div>
            </div>
          </button>
          <button type="button" className="aviso-borrar" aria-label="Borrar notificación">
            <Icon name="trash" size={18} />
          </button>
        </div>
      </div>
    </Muestra>
  </Familia>
);
