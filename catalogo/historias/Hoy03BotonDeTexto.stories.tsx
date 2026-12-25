import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/03 · Botón de texto' };

export const Hoy = () => (
  <Familia titulo="3 · Botón de texto" nota="La acción escrita como un enlace, sin caja. Hoy hay 12 formatos.">
    <Muestra n={1} nombre="Turquesa oscuro, negrita" donde="Entrar · Crea tu cuenta" decision="Sin decisión encontrada">
      <div className="ingreso-pie">
        ¿Primera vez?{' '}
        <button type="button" className="login-toggle">Crea tu cuenta</button>
      </div>
    </Muestra>
    <Muestra n={2} nombre="Turquesa claro, negrita" donde="Elige tu @usuario · Cerrar sesión" decision="Sin decisión encontrada">
      <button type="button" className="login-toggle">Cerrar sesión</button>
    </Muestra>
    <Muestra n={3} nombre="Turquesa oscuro, letra media" donde="Entrar · ¿Olvidaste tu contraseña?" decision="Sin decisión encontrada">
      <div className="ingreso-olvido">
        <button type="button" className="ingreso-olvido-boton">¿Olvidaste tu contraseña?</button>
      </div>
    </Muestra>
    <Muestra n={4} nombre="Turquesa oscuro, fino" donde="Itinerario del viaje · Editar" decision="Sin decisión encontrada">
      <div className="iti-edicion">
        <button type="button">Editar</button>
      </div>
    </Muestra>
    <Muestra n={5} nombre="Subrayado fino" donde="Tu itinerario · Elegir columnas a mano" decision="D1229">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <button type="button" className="iti-columnas">Elegir columnas a mano</button>
      </div>
    </Muestra>
    <Muestra n={6} nombre="Subrayado negrita" donde="Guía · Realizar el tutorial en otro momento" decision="Sin decisión encontrada">
      <button type="button" className="guia-otro-momento">Realizar el tutorial en otro momento</button>
    </Muestra>
    <Muestra n={7} nombre="Azul subrayado" donde="Tu parte · Ver consumos" decision="Sin decisión encontrada">
      <div className="consumos-progreso">
        <p>2 de 5 platillos elegidos</p>
        <button type="button">Ver consumos</button>
      </div>
    </Muestra>
    <Muestra n={8} nombre="Gris subrayado" donde="Viaje cerrado o esperando pagos · Salir del viaje" decision="Sin decisión encontrada">
      <button type="button" className="vjv-salir">Salir del viaje</button>
    </Muestra>
    <Muestra n={9} nombre="Gris sin subrayar" donde="Avisos · Borrar todas" decision="D178">
      <div className="avisos-actions">
        <span className="avisos-resumen">3 sin leer</span>
        <span className="avisos-acciones-botones">
          <button type="button" className="avisos-accion avisos-accion--secundaria">Borrar todas</button>
        </span>
      </div>
    </Muestra>
    <Muestra n={10} nombre="Con flecha" donde="Notas del viaje · Ver todo" decision="D290">
      <div className="nts-nota nts-nota-con-ver-todo">
        <p className="nts-nota-texto nts-nota-recortada">
          El ferry sale 9:40 del muelle norte. Lleven efectivo para el taxi de vuelta y protector solar, que en la isla
          no hay dónde comprar. Nos vemos en la entrada del hotel a las ocho y media.
        </p>
        <button type="button" className="nts-ver-todo">Ver todo<Icon name="chevron-right" size={16} /></button>
      </div>
    </Muestra>
    <Muestra n={11} nombre="Con lápiz" donde="Revisa el ticket · Modificar ítems" decision="Sin decisión encontrada">
      <div className="tk-foot">
        <button type="button" className="tk-edit-link"><Icon name="pencil" size={18} />Modificar ítems</button>
      </div>
    </Muestra>
    <Muestra n={12} nombre="Azul del navegador #0000ee" donde="Crea tu cuenta · Términos de Uso" decision="Sin decisión encontrada">
      <div className="casillas-legales">
        <label className="casilla-legal">
          <input type="checkbox" readOnly />
          <span>He leído y acepto los <a href="#terminos">Términos de Uso</a>.</span>
        </label>
      </div>
    </Muestra>
  </Familia>
);
