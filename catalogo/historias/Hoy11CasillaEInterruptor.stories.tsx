import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/11 · Casilla e interruptor' };

const fichas = [
  { texto: 'Tú', color: '#1d4ed8', marcada: true },
  { texto: 'LP', color: '#047857', marcada: true },
  { texto: 'JR', color: '#b91c1c', marcada: false },
  { texto: 'CS', color: '#7e22ce', marcada: false },
];

export const Hoy = () => (
  <Familia titulo="11 · Casilla e interruptor" nota="11 formatos hoy. Para marcar algo hay cinco dibujos, y los dos interruptores no son iguales.">
    <Muestra n={1} nombre="Cuadrada del navegador" donde="Crear cuenta · Inicio, Plan de hoy" decision="D1003 y D1234 piden la casilla, no el dibujo" fondo="var(--surface)">
      <div className="casillas-legales">
        <label className="casilla-legal">
          <input type="checkbox" />
          <span>Declaro que tengo 18 años o más.</span>
        </label>
        <label className="casilla-legal">
          <input type="checkbox" defaultChecked />
          <span>He leído y acepto los <a href="#terminos">Términos de Uso</a>.</span>
        </label>
      </div>
      <section className="plan-hoy" aria-label="Plan de hoy">
        <h3>Plan de hoy</h3>
        <label>
          <input type="checkbox" defaultChecked />
          <span><time dateTime="09:00">09:00</time></span>
          <span>Desayuno en el mercado</span>
        </label>
        <label>
          <input type="checkbox" />
          <span><time dateTime="11:30">11:30</time></span>
          <span>Museo de la ciudad</span>
        </label>
      </section>
    </Muestra>

    <Muestra n={2} nombre="Cuadrada en tarjeta" donde="Viaje · Agregar gasto, ¿Quién pagó?" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="vjt-opciones">
        <button type="button" role="checkbox" aria-checked className="vjt-opcion vjq-opcion">
          <span className="vjt-casilla" aria-hidden="true"><Icon name="check" size={16} /></span>
          <span className="vjt-crece vjt-opcion-titulo">Tú</span>
        </button>
        <button type="button" role="checkbox" aria-checked={false} className="vjt-opcion vjq-opcion">
          <span className="vjt-casilla" aria-hidden="true" />
          <span className="vjt-crece vjt-opcion-titulo">Luis</span>
        </button>
      </div>
    </Muestra>

    <Muestra n={3} nombre="Cuadrada llena" donde="Viaje · Notas, lista con tildes" decision="D290" fondo="var(--bg)">
      <div className="nts-lista nts-lista-mia">
        <div className="nts-lista-cabecera">
          <span className="nts-lista-titulo">Para el desayuno</span>
          <span className="nts-lista-cuenta">1 de 3</span>
        </div>
        <ul className="nts-items nts-items-mios">
          {[['Fruta', false], ['Hielo', true], ['Tortillas', false]].map(([texto, tildado]) => (
            <li key={String(texto)}>
              <button type="button" role="checkbox" aria-checked={Boolean(tildado)} className="nts-item">
                <span className={tildado ? 'nts-casilla nts-casilla-tildada' : 'nts-casilla'} aria-hidden="true">
                  {tildado && <Icon name="check" size={14} />}
                </span>
                <span className={tildado ? 'nts-item-texto nts-item-tildado' : 'nts-item-texto'}>{texto}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Muestra>

    <Muestra n={4} nombre="Círculo lleno" donde="Mesa · Elegir platos" decision="D240" fondo="var(--bg)">
      <div className="card qc-lista">
        <div className="qc-renglon">
          <div className="qc-fila qc-mia" data-estado="mio" role="group">
            <button type="button" className="qc-circulo qc-circulo--marcado" aria-label="Soltar Tagliatelle Bolognese" aria-pressed>
              <Icon name="check" size={14} />
            </button>
            <span className="qc-titulo"><span className="qc-nombre qc-nombre--mio">Tagliatelle Bolognese</span></span>
            <button type="button" className="qc-pildora" aria-expanded={false}>
              Entero
              <Icon name="chevron-down" size={12} />
            </button>
            <span className="qc-parte">$195</span>
          </div>
        </div>
        <div className="qc-renglon">
          <button type="button" className="qc-fila qc-libre" data-estado="libre" aria-pressed={false}>
            <span className="qc-circulo" aria-hidden="true" />
            <span className="qc-titulo"><span className="qc-nombre">Risotto ai Funghi</span></span>
            <span className="qc-precio">$220</span>
          </button>
        </div>
      </div>
    </Muestra>

    <Muestra n={5} nombre="Punto turquesa" donde="Crear mesa · ¿Cómo dividen?" decision="D366 (el «?» de al lado)" fondo="var(--bg)">
      <div className="division-options" role="radiogroup" aria-label="¿Cómo dividen?">
        <div className="div-opcion">
          <button type="button" className="div-card sel" role="radio" aria-checked>
            <div className="div-radio" />
            <div className="div-ico"><Icon name="users" size={22} /></div>
            <div style={{ flex: 1, minWidth: 0 }}><div className="div-title">Cada uno lo suyo</div></div>
          </button>
          <button type="button" className="ayuda-opcion-boton" aria-label="Cómo funciona: Cada uno lo suyo" aria-expanded={false}>
            <span className="ayuda-opcion-signo" aria-hidden="true">?</span>
          </button>
        </div>
        <div className="div-opcion">
          <button type="button" className="div-card" role="radio" aria-checked={false}>
            <div className="div-radio" />
            <div className="div-ico">÷</div>
            <div style={{ flex: 1, minWidth: 0 }}><div className="div-title">En partes iguales</div></div>
          </button>
          <button type="button" className="ayuda-opcion-boton" aria-label="Cómo funciona: En partes iguales" aria-expanded={false}>
            <span className="ayuda-opcion-signo" aria-hidden="true">?</span>
          </button>
        </div>
      </div>
    </Muestra>

    <Muestra n={6} nombre="Punto azul" donde="Viaje · Qué visitar, ¿Dónde?" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="visita-ubicacion">
        <div role="radiogroup" aria-label="¿Dónde?" className="visita-opciones">
          <label>
            <input type="radio" name="hoy11-donde" defaultChecked />
            Mi ubicación
          </label>
          <label>
            <input type="radio" name="hoy11-donde" />
            Otra zona
          </label>
        </div>
      </div>
    </Muestra>

    <Muestra n={7} nombre="Interruptor 48 × 44, azul" donde="Viaje · Itinerario, Mostrar en Inicio" decision="D1230 pide que exista, no el dibujo" fondo="var(--bg)">
      <div className="vj-card iti-ajustes">
        <label>Mostrar en Inicio
          <input type="checkbox" role="switch" defaultChecked />
        </label>
      </div>
      <div className="vj-card iti-ajustes" style={{ marginTop: 8 }}>
        <label>Mostrar en Inicio
          <input type="checkbox" role="switch" />
        </label>
      </div>
    </Muestra>

    <Muestra n={8} nombre="Interruptor 40 × 22, turquesa" donde="Más · Notificaciones" decision="Sin decisión encontrada" fondo="var(--bg)">
      <section className="card config-card" aria-label="Mesas">
        {([['Te invitan a una mesa', true, 'dining'], ['Tu mesa venció', false, 'clock']] as const).map(([titulo, encendido, icono]) => (
          <div key={titulo} className="list-row notif-row" style={{ cursor: 'default' }}>
            <span><Icon name={icono} size={16} /></span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 'var(--fs-legacy-sm)', fontWeight: 600 }}>{titulo}</div>
            </div>
            <label className="notif-switch-label">
              <span className="caption">Correo</span>
              <input type="checkbox" role="switch" className="notif-switch" aria-label={'Correo: ' + titulo} defaultChecked={encendido} />
            </label>
          </div>
        ))}
      </section>
    </Muestra>

    <Muestra n={9} nombre="Botones con tilde" donde="Viaje · Qué visitar, ¿Cuándo?" decision="Sin decisión encontrada" fondo="var(--surface)">
      <div className="visita-chips">
        <button type="button" className="visita-chip" aria-pressed={false}><span>Mañana</span></button>
        <button type="button" className="visita-chip" aria-pressed={false}><span>Tarde</span></button>
        <button type="button" className="visita-chip" aria-pressed><Icon name="check" size={16} /><span>Todo el día</span></button>
      </div>
    </Muestra>

    <Muestra n={10} nombre="Botones, elegido en naranja" donde="Mesa · Propina de la mesa" decision="Sin decisión encontrada; D845 dejó el naranja sólo para la acción principal" fondo="var(--bg)">
      {[10, null].map((elegido) => (
        <section key={String(elegido)} className="card propina-mesa" aria-label="Propina de la mesa" style={{ marginBottom: 8 }}>
          <div className="propina-mesa-titulo">Propina de la mesa</div>
          <div className="propina-mesa-opciones" role="group">
            {[0, 5, 10, 15, 20].map((pct) => (
              <button key={pct} type="button" className={pct === elegido ? 'propina-mesa-pill sel' : 'propina-mesa-pill'} aria-pressed={pct === elegido}>
                {pct}%
              </button>
            ))}
            <button type="button" className={elegido === null ? 'propina-mesa-pill propina-mesa-pill--otro sel' : 'propina-mesa-pill propina-mesa-pill--otro'} aria-pressed={elegido === null}>
              Monto en pesos
            </button>
          </div>
        </section>
      ))}
    </Muestra>

    <Muestra n={11} nombre="Iniciales con tilde" donde="Mesa · Dividir con…" decision="D1031, D1079" fondo="var(--surface)">
      <div className="hoja-de-decision" style={{ padding: 0 }}>
        <div className="reparto-personas" role="group" aria-label="Personas de la mesa">
          {fichas.map((f) => (
            <button type="button" key={f.texto} className="reparto-persona" style={{ backgroundColor: f.color }} aria-label={f.texto} aria-pressed={f.marcada}>
              {f.texto}{f.marcada && <span aria-hidden="true" className="reparto-marca">✓</span>}
            </button>
          ))}
        </div>
      </div>
    </Muestra>
  </Familia>
);
