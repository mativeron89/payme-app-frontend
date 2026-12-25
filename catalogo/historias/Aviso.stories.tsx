import { Aviso, Cartel, type TonoDeAviso } from '../../src/piezas/Aviso';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Aviso',
  parameters: {
    descripcion: 'Aviso (Alert). Un mensaje dentro de la pantalla que no se puede pasar por alto; y el cartel flotante (Toast), que aparece abajo por unos segundos.',
  },
  argTypes: {
    tono: { control: 'inline-radio', options: ['error', 'aviso', 'informacion', 'exito'] },
    titulo: { name: 'título', control: 'text' },
    detalle: { control: 'text' },
    conAccion: { name: 'con acción', control: 'boolean' },
  },
};

const ORIGENES: Record<TonoDeAviso, string> = {
  error: 'Inventario 13.1, la caja de «No pudimos cargar tu mesa» (la más usada: 7 veces): borde de 1 px, esquina de 22, dibujo a la izquierda, título y detalle gris.',
  aviso: 'Inventario 13.8, la misma caja en crema con borde marrón, como «2 filas con dudas» al importar el plan.',
  informacion: 'Derivado de la caja del 13.1 con el celeste del aviso de un viaje que espera pagos (inventario 13.10, D291); la app no tiene esta caja en celeste.',
  exito: 'Derivado de la caja del 13.1 con el verde de «Cuadra con el ticket» (inventario 13.12); la app no tiene esta caja en verde.',
};
const OTROS = 'La app muestra hoy un error de siete maneras y un aviso de tres (inventario 13.1 a 13.10): aquí queda una sola caja con cuatro tonos.';
const ACCION = 'El botón gris chico de esas mismas cajas, «Reintentar» (inventario 13.1), con 44 px de alto para el dedo.';
const CARTEL = 'Inventario 13.13, el cartel negro (D1152 a D1156): abajo y al centro, letra blanca de 13 px y esquina de 12. En el teléfono deja 16 px a cada lado y, si el texto no entra, pasa a dos renglones. En la app se va solo a los pocos segundos.';
const SOBRE_LA_BARRA = 'D1152 a D1156: en las pantallas con barra de abajo el cartel sube 104 px para no taparla.';
const CARTEL_CON_TONO = 'Derivado del cartel negro con el dibujo de cada tono delante; la app usa el mismo cartel, sin dibujo, para todo.';
const CARTEL_DE_ERROR = 'Derivado del cartel negro con el rojo de los errores de la app de fondo y letra blanca (contraste de 5,44 a 1), para que un error no se confunda con una confirmación. La app usa hoy el cartel negro también para los errores (D1150).';
const CON_CRUZ = 'Derivado de la caja del 13.1 con una cruz de 18 px a la derecha, en un botón de 44 px para el dedo. Las cajas de aviso de la app no se cierran: se van cuando el problema se resuelve.';
const CARTEL_CON_ACCION = 'Derivado del cartel negro con un botón de texto subrayado; la app no tiene un cartel con acción.';

const NOMBRES: [TonoDeAviso, string, string, string, string][] = [
  ['error', 'Error', 'No pudimos cargar tu mesa', 'Revisa la conexión y prueba de nuevo.', 'Reintentar'],
  ['aviso', 'Aviso', '2 filas con dudas', 'Revisa las fechas antes de guardar el plan.', 'Revisar'],
  ['informacion', 'Información', 'Luis marcó que te pagó', 'Revisa tu banco y confírmalo.', 'Confirmar'],
  ['exito', 'Éxito', 'Cuadra con el ticket', 'Los consumos suman $790.', 'Continuar'],
];
const lleno = { flex: '1 1 100%', minWidth: 0 } as const;
// El cartel flota sobre toda la pantalla. Aquí se muestra dentro de un marco
// para verlo quieto, cada uno en su celda.
const marco = (alto: number) => ({ position: 'relative', flex: '1 1 100%', height: alto, transform: 'translateZ(0)' }) as const;
const nada = () => undefined;
const CERRAR = { nombre: 'Cerrar el aviso', alTocar: nada };

type Args = { tono: TonoDeAviso; titulo: string; detalle: string; conAccion: boolean };
const Probador = ({ tono, titulo, detalle, conAccion }: Args) => {
  const [, nombre, , , accion] = NOMBRES.find(([t]) => t === tono)!;
  return (
    <div style={{ maxWidth: 390 }}>
      <Variante nombre={nombre + (conAccion ? ', con acción' : '')} estado="propuesto" origen={ORIGENES[tono] + (conAccion ? ' ' + ACCION : '')}>
        <div style={lleno}>
          <Aviso tono={tono} titulo={titulo} accion={conAccion ? { texto: accion, alTocar: nada } : undefined}>{detalle || undefined}</Aviso>
        </div>
      </Variante>
    </div>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'En línea, la caja con título de «No pudimos cargar tu mesa» (inventario 13.1) en cuatro tonos; flotante, el cartel negro (13.13). ' + OTROS,
  },
  render: () => (
    <Variantes columna={320}>
      {NOMBRES.map(([tono, nombre, titulo, detalle]) => (
        <Variante key={tono} nombre={'En línea · ' + nombre} estado="propuesto" origen={ORIGENES[tono]}>
          <div style={lleno}><Aviso tono={tono} titulo={titulo}>{detalle}</Aviso></div>
        </Variante>
      ))}
      <Variante nombre="En línea · Con acción" estado="propuesto" origen={ACCION}>
        <div style={lleno}>
          <Aviso tono="error" titulo="No pudimos cargar tu mesa" accion={{ texto: 'Reintentar', alTocar: nada }}>Revisa la conexión y prueba de nuevo.</Aviso>
        </div>
      </Variante>
      <Variante nombre="En línea · Sólo el título" estado="propuesto" origen={ORIGENES.aviso}>
        <div style={lleno}><Aviso tono="aviso" titulo="2 filas con dudas" /></div>
      </Variante>
      <Variante nombre="En línea · Con cruz para cerrar" estado="propuesto" origen={CON_CRUZ}>
        <div style={lleno}>
          <Aviso tono="informacion" titulo="Luis marcó que te pagó" cerrar={CERRAR}>Revisa tu banco y confírmalo.</Aviso>
        </div>
      </Variante>
      <Variante nombre="Cartel flotante" estado="propuesto" origen={CARTEL} fondo="var(--surface)">
        <div style={marco(72)}><Cartel>Te sumaste a la mesa</Cartel></div>
      </Variante>
      <Variante nombre="Cartel flotante · Con tono" estado="propuesto" origen={CARTEL_CON_TONO} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="exito">Quitaste a Luis del viaje.</Cartel></div>
      </Variante>
      <Variante nombre="Cartel flotante · De error" estado="propuesto" origen={CARTEL_DE_ERROR} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="error">No pudimos quitar a Luis del viaje.</Cartel></div>
      </Variante>
      <Variante nombre="Cartel flotante · Con acción" estado="propuesto" origen={CARTEL_CON_ACCION} fondo="var(--surface)">
        <div style={marco(72)}><Cartel accion={{ texto: 'Deshacer', alTocar: nada }}>Borraste el aviso.</Cartel></div>
      </Variante>
    </Variantes>
  ),
};

export const EnLinea = {
  name: 'En línea',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ORIGENES.error + ' ' + OTROS },
  args: { tono: 'error', titulo: 'No pudimos cargar tu mesa', detalle: 'Revisa la conexión y prueba de nuevo.', conAccion: false },
  render: Probador,
};

export const ConAccion = {
  name: 'Con acción',
  parameters: { estado: 'propuesto', origen: ACCION },
  render: () => (
    <Variantes columna={320}>
      {NOMBRES.map(([tono, nombre, titulo, detalle, accion]) => (
        <Variante key={tono} nombre={nombre + ', con acción'} estado="propuesto" origen={ORIGENES[tono] + ' ' + ACCION}>
          <div style={lleno}><Aviso tono={tono} titulo={titulo} accion={{ texto: accion, alTocar: nada }}>{detalle}</Aviso></div>
        </Variante>
      ))}
    </Variantes>
  ),
};

export const CartelFlotante = {
  name: 'Cartel flotante',
  parameters: { estado: 'propuesto', origen: CARTEL },
  render: () => (
    <Variantes columna={360}>
      <Variante nombre="Sin barra de abajo" estado="propuesto" origen={CARTEL} fondo="var(--surface)">
        <div style={marco(72)}><Cartel>Te sumaste a la mesa</Cartel></div>
      </Variante>
      <Variante nombre="Arriba de la barra de abajo" estado="propuesto" origen={SOBRE_LA_BARRA} fondo="var(--surface)">
        <div style={marco(152)}><Cartel sobreLaBarra>Quitaste a Luis del viaje.</Cartel></div>
      </Variante>
    </Variantes>
  ),
};

export const CartelConTonoYAccion = {
  name: 'Cartel con tono y con acción',
  parameters: { estado: 'propuesto', origen: CARTEL_CON_TONO },
  render: () => (
    <Variantes columna={360}>
      <Variante nombre="Error" estado="propuesto" origen={CARTEL_DE_ERROR + ' Un error interrumpe al lector de pantalla.'} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="error">No pudimos quitar a Luis del viaje.</Cartel></div>
      </Variante>
      <Variante nombre="Aviso" estado="propuesto" origen={CARTEL_CON_TONO} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="aviso">La mesa vence en 10 minutos.</Cartel></div>
      </Variante>
      <Variante nombre="Información" estado="propuesto" origen={CARTEL_CON_TONO} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="informacion">Ya aparece en tu Inicio.</Cartel></div>
      </Variante>
      <Variante nombre="Éxito" estado="propuesto" origen={CARTEL_CON_TONO} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="exito">Quitaste a Luis del viaje.</Cartel></div>
      </Variante>
      <Variante nombre="Con acción" estado="propuesto" origen={CARTEL_CON_ACCION} fondo="var(--surface)">
        <div style={marco(72)}><Cartel accion={{ texto: 'Deshacer', alTocar: nada }}>Borraste el aviso.</Cartel></div>
      </Variante>
    </Variantes>
  ),
};

export const ConCruzParaCerrar = {
  name: 'Con cruz para cerrar',
  parameters: { estado: 'propuesto', origen: CON_CRUZ },
  render: () => (
    <Variantes columna={320}>
      {NOMBRES.map(([tono, nombre, titulo, detalle]) => (
        <Variante key={tono} nombre={nombre + ', con cruz'} estado="propuesto" origen={CON_CRUZ}>
          <div style={lleno}><Aviso tono={tono} titulo={titulo} cerrar={CERRAR}>{detalle}</Aviso></div>
        </Variante>
      ))}
      <Variante nombre="Con acción y con cruz" estado="propuesto" origen={CON_CRUZ + ' ' + ACCION}>
        <div style={lleno}>
          <Aviso tono="aviso" titulo="2 filas con dudas" accion={{ texto: 'Revisar', alTocar: nada }} cerrar={CERRAR}>Revisa las fechas antes de guardar el plan.</Aviso>
        </div>
      </Variante>
      <Variante nombre="Sólo el título, con cruz" estado="propuesto" origen={CON_CRUZ}>
        <div style={lleno}><Aviso tono="exito" titulo="Cuadra con el ticket" cerrar={CERRAR} /></div>
      </Variante>
      <Variante nombre="En un teléfono angosto" estado="propuesto" origen={CON_CRUZ} ancho={260}>
        <div style={lleno}><Aviso tono="error" titulo="No pudimos cargar tu mesa" cerrar={CERRAR}>Revisa la conexión y prueba de nuevo.</Aviso></div>
      </Variante>
    </Variantes>
  ),
};

export const CartelDeError = {
  name: 'Cartel de error',
  parameters: { estado: 'propuesto', origen: CARTEL_DE_ERROR },
  render: () => (
    <Variantes columna={360}>
      <Variante nombre="De error" estado="propuesto" origen={CARTEL_DE_ERROR} fondo="var(--surface)" nota="Interrumpe al lector de pantalla.">
        <div style={marco(72)}><Cartel tono="error">No pudimos quitar a Luis del viaje.</Cartel></div>
      </Variante>
      <Variante nombre="De error, con acción" estado="propuesto" origen={CARTEL_DE_ERROR + ' ' + CARTEL_CON_ACCION} fondo="var(--surface)">
        <div style={marco(72)}><Cartel tono="error" accion={{ texto: 'Reintentar', alTocar: nada }}>No pudimos guardar el gasto.</Cartel></div>
      </Variante>
      <Variante nombre="De error, arriba de la barra de abajo" estado="propuesto" origen={CARTEL_DE_ERROR + ' ' + SOBRE_LA_BARRA} fondo="var(--surface)">
        <div style={marco(152)}><Cartel tono="error" sobreLaBarra>No pudimos quitar a Luis del viaje.</Cartel></div>
      </Variante>
      <Variante nombre="El negro de siempre, para comparar" estado="propuesto" origen={CARTEL} fondo="var(--surface)">
        <div style={marco(72)}><Cartel>Quitaste a Luis del viaje.</Cartel></div>
      </Variante>
    </Variantes>
  ),
};
