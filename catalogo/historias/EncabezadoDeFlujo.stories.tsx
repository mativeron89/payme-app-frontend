import { AppHeaderFlow } from '../../src/components/AppHeader';
import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Encabezado de flujo',
  parameters: {
    descripcion: 'Encabezado de flujo (Flow header). El encabezado de los pasos de escanear, crear la mesa y elegir consumos: la flecha para volver un paso, o la casita para salir a Inicio, el logo al centro y la campana. Es el mismo encabezado que usa la app, sin copiar.',
  },
};

const nada = () => undefined;

const FLECHA = 'D1094 y D1166: en los pasos de un flujo va la flecha para volver, el logo al centro y la campana, sin saludo. Inventario 5, n.º 3, «Flecha y logo».';
const CASITA = 'D1103: al compartir la mesa, «Ir a Inicio» queda como casita sola. Inventario 5, n.º 5, «Casita» (capturas 401 y 501). El lector de pantalla dice «Ir a Inicio».';
const CAMPANA = 'Mientras un paso está guardando, la campana no abre los avisos: muestra «Termina este paso para abrir tus avisos.» y la persona sigue donde estaba. Sin decisión encontrada.';

// El aire que deja la app debajo de la tarjeta de título.
const ABAJO = '0 0 16px';
const Titulo = ({ nombre, icono = 'mesa' }: { nombre: string; icono?: 'mesa' | 'compartir' }) => (
  <div className="title-card">
    <FilaDeTitulo icono={icono}>
      <h1 className="title-card-title">{nombre}</h1>
    </FilaDeTitulo>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'El encabezado de los pasos de escanear y de la mesa (inventario 5, n.º 3 y n.º 5): con la flecha vuelve un paso y con la casita sale a Inicio (D1094, D1103 y D1166).',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con flecha" estado="propuesto" origen={FLECHA} telefono={375} relleno={ABAJO}>
        <AppHeaderFlow onBack={nada} bellBlocked />
        <Titulo nombre="¿Cómo dividen?" />
      </Variante>
      <Variante nombre="Con la casita" estado="propuesto" origen={CASITA} telefono={375} relleno={ABAJO}>
        <AppHeaderFlow onBack={nada} backLabel="Ir a Inicio" backIcon="home" bellBlocked />
        <Titulo nombre="Compartir la mesa" icono="compartir" />
      </Variante>
      <Variante nombre="Angosto" estado="propuesto" origen={FLECHA} telefono={320} relleno={ABAJO}>
        <AppHeaderFlow onBack={nada} bellBlocked />
        <Titulo nombre="Tus consumos" />
      </Variante>
    </Variantes>
  ),
};

export const ConFlecha = {
  name: 'Con flecha',
  parameters: { estado: 'propuesto', origen: FLECHA, nota: CAMPANA },
  render: () => (
    <Telefono ancho={375} relleno={ABAJO}>
      <AppHeaderFlow onBack={nada} bellBlocked />
      <Titulo nombre="¿Cómo dividen?" />
    </Telefono>
  ),
};

export const ConLaCasita = {
  name: 'Con la casita',
  parameters: { estado: 'propuesto', origen: CASITA, nota: CAMPANA },
  render: () => (
    <Telefono ancho={375} relleno={ABAJO}>
      <AppHeaderFlow onBack={nada} backLabel="Ir a Inicio" backIcon="home" bellBlocked />
      <Titulo nombre="Compartir la mesa" icono="compartir" />
    </Telefono>
  ),
};
