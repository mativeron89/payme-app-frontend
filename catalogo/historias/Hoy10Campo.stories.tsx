import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/10 · Campo para escribir' };

const fondo = 'var(--bg)';

export const Hoy = () => (
  <Familia titulo="10 · Campo para escribir" nota="Donde se escribe. Hoy hay 12 formatos.">
    <Muestra n={1} nombre="Borde fuerte, esquina 12" donde="Entrar y Crea tu cuenta" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="ingreso-tarjeta">
        <label className="ingreso-campo">
          <span className="ingreso-etiqueta">Contraseña</span>
          <input className="input ingreso-input" type="password" placeholder="Tu contraseña" />
        </label>
      </div>
    </Muestra>
    <Muestra n={2} nombre="Borde fuerte, esquina 10" donde="Amigos · Nuevo grupo" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="card card-p">
        <div className="sectlabel">Nuevo grupo</div>
        <input className="input" placeholder="Nombre (Familia, Trabajo…)" />
      </div>
    </Muestra>
    <Muestra n={3} nombre="Borde pálido, esquina 10" donde="Crear viaje · Nombre del viaje" decision="Sin decisión encontrada" fondo={fondo}>
      <section className="vj-card">
        <label className="vjc-etiqueta" htmlFor="hoy10-nombre">Nombre del viaje</label>
        <input id="hoy10-nombre" className="input vjc-input" defaultValue="Vuelo a Cancún" />
      </section>
    </Muestra>
    <Muestra n={4} nombre="Borde pálido, esquina 12" donde="Carga manual de un gasto" decision="Sin decisión encontrada" fondo={fondo}>
      <section className="vj-card vjm-campos">
        <label className="vjm-campo">
          <span className="vjm-rotulo">Descripción</span>
          <input className="vjm-input" placeholder="Por ejemplo: gasolina" />
        </label>
        <label className="vjm-campo">
          <span className="vjm-rotulo">Monto</span>
          <input className="vjm-input vjm-monto" inputMode="decimal" placeholder="$0.00" />
        </label>
      </section>
    </Muestra>
    <Muestra n={5} nombre="Borde pálido, esquina 16" donde="Configuración · editar tu nombre" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="profile-name-editor" style={{ width: '100%', marginTop: 0 }}>
        <label>
          <span>Nombre</span>
          <input defaultValue="Ana" style={{ fontSize: 16, fontWeight: 400 }} />
        </label>
      </div>
    </Muestra>
    <Muestra n={6} nombre="Buscador sin borde" donde="Amigos · Buscar entre tus amigos" decision="D195" fondo={fondo}>
      <div className="card">
        <div className="social-search">
          <Icon name="search" size={18} aria-hidden="true" />
          <input className="social-search-input" placeholder="Buscar entre tus amigos" aria-label="Buscar entre tus amigos" />
        </div>
      </div>
    </Muestra>
    <Muestra n={7} nombre="Buscador con borde pálido" donde="Crear viaje · Miembros" decision="Sin decisión encontrada" fondo={fondo}>
      <section className="vj-card">
        <div className="vjc-buscar">
          <span className="vjc-buscar-icono"><Icon name="search" size={18} /></span>
          <input className="input vjc-input vjc-buscar-input" type="search" placeholder="Nombre o @usuario" />
        </div>
      </section>
    </Muestra>
    <Muestra n={8} nombre="Buscador sin estilo propio" donde="Hoja para elegir país o moneda" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="vjm-hoja">
        <input type="search" className="vjc-input" placeholder="Busca una moneda" aria-label="Busca una moneda" />
      </div>
    </Muestra>
    <Muestra n={9} nombre="Con «@»" donde="Elige tu @usuario" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="arroba-campo">
        <label className="arroba-etiqueta" htmlFor="hoy10-arroba">Tu @usuario</label>
        <div className="arroba-input">
          <span className="arroba-prefijo" aria-hidden="true">@</span>
          <input id="hoy10-arroba" className="arroba-texto" defaultValue="ana.lopez" />
        </div>
        <div className="arroba-ayuda">De 3 a 20 caracteres: minúsculas, números, punto y guion bajo.</div>
      </div>
    </Muestra>
    <Muestra n={10} nombre="Casilleros de código" donde="Inicio · Unirme con código" decision="Sin decisión encontrada" fondo={fondo}>
      <div className="unirse-cuerpo">
        <label className="unirse-guia" htmlFor="hoy10-codigo">Escribe el código de la mesa</label>
        <div className="unirse-campo">
          <span className="unirse-prefijo" aria-hidden="true">PA-</span>
          <div className="unirse-celdas">
            <span className="unirse-celda" aria-hidden="true" />
            <span className="unirse-celda" aria-hidden="true" />
            <span className="unirse-celda" aria-hidden="true" />
            <span className="unirse-celda" aria-hidden="true" />
            <span className="unirse-celda" aria-hidden="true" />
            <input id="hoy10-codigo" className="unirse-input" type="text" inputMode="numeric" />
          </div>
        </div>
      </div>
    </Muestra>
    <Muestra n={11} nombre="Con «$» afuera" donde="Engranaje de la mesa · propina, monto en pesos" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="propina-mesa-otro">
        <span aria-hidden="true">$</span>
        <input className="input" inputMode="decimal" placeholder="0.00" aria-label="Monto de la propina de la mesa" />
        <button type="button" className="btn btn-turquesa btn-sm btn-fit">Fijar</button>
      </div>
    </Muestra>
    <Muestra n={12} nombre="Hoja en blanco" donde="Notas del viaje · escribir una nota" decision="D290" fondo="var(--surface)">
      <textarea className="nts-campo-nota" placeholder="Escribe un plan, un horario, un dato…" aria-label="Nota" />
    </Muestra>
  </Familia>
);
