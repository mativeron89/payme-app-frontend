import { EstadoVacio } from '../../src/components/EstadoVacio';
import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/14 · Vacío y carga' };

const nada = () => undefined;

export const Hoy = () => (
  <Familia titulo="14 · Vacío y carga" nota="11 formatos hoy. Qué se ve cuando no hay nada, o mientras la app está trabajando.">
    <Muestra n={1} nombre="Vacío: suelto al centro" donde="Inicio · sin mesas abiertas" decision="D277, D839" fondo="var(--bg)">
      <EstadoVacio inicio titulo="No tienes mesas abiertas" onClick={nada} aria-label="No tienes mesas abiertas. Escanear un ticket" />
    </Muestra>

    <Muestra n={2} nombre="Vacío: ícono, frase y enlace" donde="Mesas · sin mesas cerradas" decision="Sin decisión encontrada" fondo="var(--bg)">
      <EstadoVacio titulo="Todavía no cerraste ninguna mesa." icono="receipt" accion="Escanear" onClick={nada} />
    </Muestra>

    <Muestra n={3} nombre="Vacío: tarjeta, ícono y botón" donde="Viajes · sin viajes" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="vj-card vjl-vacio">
        <span className="vjl-ico" aria-hidden="true">
          <Icon name="briefcase" size={22} />
        </span>
        <div className="vjl-vacio-titulo">Todavía no tienes viajes</div>
        <button type="button" className="btn btn-navy">
          <Icon name="plus" size={20} />
          Crear viaje
        </button>
      </div>
    </Muestra>

    <Muestra n={4} nombre="Vacío: círculo con ícono" donde="Avisos y Bloqueados" decision="D178" fondo="var(--bg)">
      <div className="aviso-empty">
        <span className="aviso-empty-icono"><Icon name="bell" size={28} /></span>
        <div className="aviso-empty-titulo">No tienes avisos.</div>
      </div>
    </Muestra>

    <Muestra n={5} nombre="Vacío: ícono y letra gris" donde="Amigos · sin amigos" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="empty">
        <div className="emoji"><Icon name="users" size={40} /></div>
        Todavía no agregaste amigos.
      </div>
    </Muestra>

    <Muestra n={6} nombre="Vacío: ícono, texto largo y enlace" donde="Más · Mis estadísticas" decision="Sin decisión encontrada. Es la misma pieza del 2, con el título más grande" fondo="var(--surface)">
      <section className="est-resumen est-panel" aria-labelledby="hoy14-resumen">
        <h2 id="hoy14-resumen">Tu consumo registrado</h2>
        <EstadoVacio claseTitulo="est-vacio" icono="receipt" accion="Ir a Inicio" onClick={nada} titulo="Todavía no registramos consumos este mes." />
      </section>
    </Muestra>

    <Muestra n={7} nombre="Vacío: renglón gris" donde="Viaje · Notas, alguien que no anotó" decision="Sin decisión encontrada" fondo="var(--bg)">
      <section className="nts-apartado" aria-label="Apartado de Diego Torres">
        <div className="nts-cabecera">
          <span className="nts-avatar nts-avatar-normal" aria-hidden="true">DT</span>
          <span className="nts-quien">
            <span className="nts-nombre">Diego Torres</span>
            <span className="nts-resumen">Todavía no anotó nada</span>
          </span>
        </div>
      </section>
    </Muestra>

    <Muestra n={8} nombre="Carga: línea" donde="Inicio y Mesas · mientras llegan las mesas" decision="D1100 pide que se vea y no está: la línea es casi del color del fondo" fondo="var(--bg)">
      <div aria-busy="true" aria-label="Cargando tus mesas">
        <div className="pago-row sk">
          <span className="sk-line w55" />
          <span className="sk-line w40" />
        </div>
      </div>
    </Muestra>

    <Muestra n={9} nombre="Carga: renglón gris" donde="Viaje · Qué visitar" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="vj-card">
        <div role="status" className="loading">Armando tu recorrido…</div>
        {[1, 2, 3, 4].map((n) => <div key={n} aria-hidden="true" className="visita-esqueleto" />)}
      </div>
    </Muestra>

    <Muestra n={10} nombre="Carga: casi nada" donde="Mesa · mientras llega la mesa" decision="Sin decisión encontrada" fondo="var(--bg)">
      <div className="sk-neutro" aria-busy="true" aria-label="Cargando mesa…"><span className="sk-line w55" /></div>
    </Muestra>

    <Muestra n={11} nombre="Carga: arranque" donde="Al abrir la app" decision="D286, D300, D330">
      <p style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text)' }}>
        No se puede mostrar suelto: la pantalla de arranque está escrita en la página de entrada de la app, con su estilo ahí mismo. No tiene componente ni hoja de estilos para cargar aquí. Es fondo azul, dos puntas turquesas y la palabra PayMe al centro.
      </p>
    </Muestra>
  </Familia>
);
