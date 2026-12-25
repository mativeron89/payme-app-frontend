import type { ReactNode } from 'react';
import { Icon } from '../../src/components/Icon';
import { ManijaDeLaHoja } from '../../src/components/ManijaDeLaHoja';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/15 · Hoja desde abajo' };

// La pantalla del teléfono: el velo y la hoja de la app (pegados a la ventana) quedan adentro de este marco.
// El alto máximo de cada hoja va en porcentaje del marco, con el mismo número que la app usa sobre la pantalla.
const Pantalla = ({ alto, fondo = 'var(--bg)', children }: { alto: number; fondo?: string; children: ReactNode }) => (
  <div style={{ position: 'relative', transform: 'translateZ(0)', height: alto, overflow: 'hidden', background: fondo }}>
    {children}
  </div>
);
const fichas = [
  { texto: 'Tú', color: '#1d4ed8', marcada: true },
  { texto: 'LP', color: '#047857', marcada: false },
  { texto: 'JR', color: '#b91c1c', marcada: false },
  { texto: 'CS', color: '#7e22ce', marcada: false },
];
const monedas = [
  ['Afgani afgano', 'AFN'], ['Ariari malgache', 'MGA'], ['Balboa panameño', 'PAB'], ['Bat tailandés', 'THB'],
  ['Bir etíope', 'ETB'], ['Bolívar venezolano', 'VES'], ['Boliviano', 'BOB'], ['Cedi ghanés', 'GHS'],
  ['Chelín keniano', 'KES'], ['Chelín somalí', 'SOS'], ['Chelín tanzano', 'TZS'],
];
const ticket = [
  [1, 'Tagliatelle Bolognese', '$195', ''], [1, 'Risotto ai Funghi', '$220', ''], [1, 'Pizza Margherita', '$185', ''],
  [2, 'Tiramisú', '$140', '2 × $70'], [1, 'Agua mineral', '$40', ''], [1, 'Vino tinto (copa)', '$60', ''],
] as const;

export const Hoy = () => (
  <Familia titulo="15 · Hoja desde abajo" nota="9 formatos hoy. El gesto es uno solo (D1052 y D1061): todas bajan deslizando. Cambian el título, la cruz y el lugar de los botones.">
    <Muestra n={1} nombre="Título mediano, botones al lado" donde="Mesa · Dividir con…" decision="D1031" fondo="var(--surface)">
      <Pantalla alto={520}>
        <div className="sheet-overlay">
          <div className="sheet hoja-de-decision" role="dialog" aria-modal="true" aria-labelledby="hoy15-uno" style={{ maxHeight: '94%' }}>
            <ManijaDeLaHoja />
            <h2 data-cabecera-hoja id="hoy15-uno">Dividir Tagliatelle Bolognese</h2>
            <p>Elige quiénes lo comparten. Cada quien recibe la misma parte.</p>
            <div className="reparto-personas" role="group" aria-label="Personas de la mesa">
              {fichas.map((f) => (
                <button type="button" key={f.texto} className="reparto-persona" style={{ backgroundColor: f.color }} aria-label={f.texto} aria-pressed={f.marcada}>
                  {f.texto}{f.marcada && <span aria-hidden="true" className="reparto-marca">✓</span>}
                </button>
              ))}
            </div>
            <div aria-live="polite">Elige al menos 2 personas.</div>
            <p>Cada persona verá su parte y podrá soltarla mientras la mesa esté abierta; tú no podrás deshacerlo.</p>
            <button type="button" className="btn btn-navy reparto-asignar" disabled>Asignar</button>
            <button type="button" className="btn btn-ghost">Cancelar</button>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={2} nombre="Título grande, botones apilados" donde="Viaje · Borrar una actividad, salir sin guardar" decision="D867 usa esta hoja. Es la misma pieza del 1, sin la lista de personas" fondo="var(--surface)">
      <Pantalla alto={380}>
        <div className="sheet-overlay">
          <div className="sheet hoja-de-decision" role="dialog" aria-modal="true" aria-labelledby="hoy15-dos" style={{ maxHeight: '70%' }}>
            <ManijaDeLaHoja />
            <h2 data-cabecera-hoja id="hoy15-dos">¿Borrar «Vuelo a Cancún»?</h2>
            <p>Esta actividad se borra para todo el grupo.</p>
            <button type="button" className="btn btn-ghost btn-texto-peligro">Borrar</button>
            <button type="button" className="btn btn-ghost">Cancelar</button>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={3} nombre="Título con cruz chica" donde="Mesa · Cerrar la mesa" decision="D1052" fondo="var(--surface)">
      <Pantalla alto={640}>
        <div className="sheet-overlay">
          <div className="sheet" role="dialog" aria-modal="true" aria-label="¿Cerrar la mesa?" style={{ maxHeight: '94%' }}>
            <ManijaDeLaHoja />
            <div className="sheet-head">
              <span className="sheet-title">¿Cerrar la mesa?</span>
              <button type="button" className="sheet-close" aria-label="Cerrar">✕</button>
            </div>
            <p className="note note-amber cerrar-mesa-sin-dueno">
              <strong>Quedan 6 platos sin dueño ($645)</strong>
              {' '}Si cierras ahora, esos platos quedan fuera de las partes.
            </p>
            <p className="cerrar-mesa-aviso">Revisa lo que elegiste: después de cerrar ya no se puede modificar.</p>
            <div className="cerrar-mesa-mios">
              <p className="cerrar-mesa-mios-titulo">Lo que elegiste</p>
              <ul>
                <li>Tagliatelle Bolognese</li>
              </ul>
            </div>
            <ul className="cerrar-mesa-lista">
              <li>La mesa se cierra para todos.</li>
              <li>Lo que cada quien eligió queda como su consumo.</li>
              <li>No se puede reabrir: para seguir, abre una mesa nueva.</li>
            </ul>
            <div className="cerrar-mesa-acciones">
              <button type="button" className="btn btn-ghost">Revisar</button>
              <button type="button" className="btn btn-navy">Sí, cerrar la mesa</button>
            </div>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={4} nombre="Título centrado, sin cruz" donde="Viaje · Cerrar el viaje" decision="D255" fondo="var(--surface)">
      <Pantalla alto={520}>
        <div className="sheet-overlay">
          <div className="sheet vjv-sheet" role="dialog" aria-modal="true" aria-label="Cerrar viaje" style={{ maxHeight: '85%' }}>
            <ManijaDeLaHoja />
            <div className="vjv-hoja">
              <h2 data-cabecera-hoja className="vjv-hoja-titulo">¿Cerrar Cancún 2026?</h2>
              <p className="vjv-hoja-texto">Ya no se podrán cargar tickets.</p>
              <p className="vjv-hoja-aviso">
                <Icon name="warning" size={18} />
                <span>Diego Torres todavía no eligió en Mariscos El Faro del 8 oct. Si cierras ahora, los $565 que faltan se le asignan a Diego.</span>
              </p>
              <p className="vjv-hoja-pie">Se avisa a todos.</p>
              <div className="vjv-hoja-botones">
                <button type="button" className="btn btn-navy">Cerrar viaje</button>
                <button type="button" className="btn btn-ghost">Revisar tickets</button>
              </div>
            </div>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={5} nombre="Cancelar y Guardar arriba" donde="Viaje · Notas, nota nueva" decision="D290" fondo="var(--surface)">
      <Pantalla alto={480}>
        <div className="sheet-overlay">
          <div className="sheet nts-hoja" role="dialog" aria-modal="true" aria-label="Nota nueva" style={{ maxHeight: '88%' }}>
            <ManijaDeLaHoja />
            <div data-cabecera-hoja className="nts-hoja-barra">
              <button type="button" className="nts-hoja-cancelar">Cancelar</button>
              <h2 className="nts-hoja-titulo">Nota nueva</h2>
              <button type="button" className="nts-hoja-guardar" disabled>Guardar</button>
            </div>
            <textarea className="nts-campo-nota" placeholder="Escribe un plan, un horario, un dato…" aria-label="Nota" defaultValue="" />
            <div className="nts-hoja-pie">
              <span className="nts-hoja-ayuda">La ven todos los del viaje.</span>
              <span className="nts-contador">0 / 500</span>
            </div>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={6} nombre="Casi toda la pantalla" donde="Viaje · Agregar gasto, elegir la moneda" decision="Sin decisión encontrada" fondo="var(--surface)">
      <Pantalla alto={700}>
        <div className="sheet-overlay">
          <div className="sheet vjm-hoja" role="dialog" aria-modal="true" aria-label="Elige la moneda" style={{ maxHeight: '85%' }}>
            <ManijaDeLaHoja />
            <div className="sheet-head">
              <span className="sheet-title">Elige la moneda</span>
              <button type="button" className="sheet-close" aria-label="Cerrar">✕</button>
            </div>
            <input type="search" className="vjc-input" placeholder="Busca una moneda" aria-label="Busca una moneda" defaultValue="" />
            <div className="vjm-opciones">
              <button className="vjm-opcion" type="button" aria-pressed>
                <span>Peso mexicano<small>Del viaje</small></span>
                <strong>MXN ✓</strong>
              </button>
              {monedas.map(([nombre, codigo]) => (
                <button key={codigo} className="vjm-opcion" type="button" aria-pressed={false}>
                  <span>{nombre}</span>
                  <strong>{codigo}</strong>
                </button>
              ))}
            </div>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={7} nombre="Título con cruz grande" donde="Mesa · Configuración de la mesa (el engranaje)" decision="Sin decisión encontrada" fondo="var(--surface)">
      <Pantalla alto={560}>
        <div className="sheet-overlay">
          <div className="sheet hoja-de-la-mesa" role="dialog" aria-modal="true" aria-label="Configuración de la mesa" style={{ maxHeight: '94%' }}>
            <ManijaDeLaHoja />
            <div className="sheet-head">
              <span className="sheet-title">Configuración de la mesa</span>
              <button type="button" className="sheet-close" aria-label="Cerrar">✕</button>
            </div>
            <p className="mesa-codigo-para-unirse">
              Código para unirse: <strong>PA-9910</strong>
            </p>
            <p className="caption" style={{ textAlign: 'center' }}>Aquí va el QR de la mesa: no se puede mostrar suelto, se dibuja con el link real.</p>
            <a className="btn share-wa miparte-wa" href="#whatsapp">
              <Icon name="message" size={18} className="ico-inline" /> Compartir por WhatsApp
            </a>
            <div className="mesa-secondary-actions">
              <div className="mesa-acciones-fila">
                <button type="button" className="btn btn-borde-turquesa btn-sm" aria-label="Copiar link de invitación">
                  <Icon name="link" size={16} className="ico-inline" /> Copiar link
                </button>
                <button type="button" className="btn btn-turquesa btn-sm" aria-label="Invitar amigos de PayMe">
                  <Icon name="users" size={16} className="ico-inline" /> Invitar amigos
                </button>
              </div>
            </div>
            <section className="card propina-mesa" aria-label="Propina de la mesa">
              <div className="propina-mesa-titulo">Propina de la mesa</div>
              <div className="propina-mesa-opciones" role="group">
                {[0, 5, 10, 15, 20].map((pct) => (
                  <button key={pct} type="button" className={pct === 10 ? 'propina-mesa-pill sel' : 'propina-mesa-pill'} aria-pressed={pct === 10}>{pct}%</button>
                ))}
                <button type="button" className="propina-mesa-pill propina-mesa-pill--otro" aria-pressed={false}>Monto en pesos</button>
              </div>
            </section>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={8} nombre="Suelta, sin tocar los bordes" donde="Crear mesa · hoja del ticket" decision="D935" fondo="var(--surface)">
      <Pantalla alto={760}>
        <div className="ticket-sheet-layer sheet-overlay">
          <div className="ticket-sheet-overlay" style={{ background: 'transparent' }} aria-hidden="true" />
          <div className="ticket-sheet" role="dialog" aria-modal="true" aria-labelledby="hoy15-ticket">
            <div className="ticket-sheet-head" data-cabecera-hoja>
              <span id="hoy15-ticket">Ticket · 6 consumos</span>
              <button type="button" aria-label="Cerrar hoja del ticket">×</button>
            </div>
            <div className="ticket-sheet-scroll">
              <div className="tk-fold-body">
                <div className="tk-fold-restaurant">
                  <div className="tk-fold-name-row">
                    <div className="tk-fold-name">Tacos El Güero</div>
                  </div>
                </div>
                <div className="tk-list">
                  {ticket.map(([cantidad, nombre, precio, unitario]) => (
                    <div className="tk-row " key={nombre}>
                      <span className="tk-qty">{cantidad}</span>
                      <span className="tk-name ">
                        <span>{nombre}</span>
                        {unitario && <small className="tk-precio-unitario">{unitario}</small>}
                      </span>
                      <span className="tk-price">{precio}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="ticket-cuadre-slot">
              <div className="cuadre-ticket cuadre-ticket--cuadra">
                <Icon name="check" size={18} />
                <span>Cuadra con el ticket: $790.</span>
              </div>
            </div>
          </div>
        </div>
      </Pantalla>
    </Muestra>

    <Muestra n={9} nombre="Tarjeta al centro" donde="Ingreso · Elige tu usuario, contraseña nueva, permisos" decision="Sin decisión encontrada" fondo="var(--surface)">
      <Pantalla alto={560}>
        <div className="login-screen" style={{ minHeight: '100%' }}>
          <section className="login-card puerta-arroba" role="dialog" aria-modal="true" aria-labelledby="hoy15-usuario">
            <h1 id="hoy15-usuario" className="h2">Elige tu @usuario</h1>
            <p className="body-text">Es cómo te van a encontrar tus amigos en PayMe, sin usar tu correo.</p>
            <form>
              <div className="arroba-campo">
                <label className="arroba-etiqueta" htmlFor="hoy15-campo">Tu @usuario</label>
                <div className="arroba-input">
                  <span className="arroba-prefijo" aria-hidden="true">@</span>
                  <input id="hoy15-campo" className="arroba-texto" defaultValue="ana.lopez" autoCapitalize="none" autoComplete="off" spellCheck={false} />
                </div>
                <div className="arroba-ayuda" aria-live="polite">De 3 a 20 caracteres: minúsculas, números, punto y guion bajo.</div>
              </div>
              <p className="body-text puerta-legal-nota">Puedes cambiarlo una vez cada 30 días.</p>
              <button type="button" className="ingreso-entrar">Continuar</button>
            </form>
            <button type="button" className="login-toggle">Cerrar sesión</button>
          </section>
        </div>
      </Pantalla>
    </Muestra>
  </Familia>
);
