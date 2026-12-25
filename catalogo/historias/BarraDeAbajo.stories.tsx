import { useState } from 'react';
import { BarraDeAbajo, type LugarDeLaBarra, type TextosDeLaBarra } from '../../src/piezas/BarraDeAbajo';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Barra de abajo',
  parameters: {
    descripcion: 'Barra de abajo (Bottom navigation). Los cuatro lugares de la app y, al centro, el círculo de Escanear. Es una pieza nueva con las medidas de la barra de la app, tomadas del estilo que calcula el navegador.',
  },
  argTypes: {
    activo: { name: 'lugar activo', control: 'inline-radio', options: ['inicio', 'mesas', 'amigos', 'mas', 'ninguno'] },
    pendientes: { name: 'solicitudes pendientes', control: { type: 'number', min: 0, max: 30 } },
  },
};

const nada = () => undefined;

// Los textos de la barra de la app. La pieza no trae ninguno: los recibe.
const TEXTOS: TextosDeLaBarra = {
  navegacion: 'Navegación principal', inicio: 'Inicio', mesas: 'Mesas', escanear: 'Escanear', amigos: 'Amigos', mas: 'Más',
  amigosConPendientes: cantidad => (cantidad === 1 ? 'Amigos, 1 solicitud pendiente' : `Amigos, ${cantidad} solicitudes pendientes`),
};

const BARRA = 'Inventario 16, n.º 1, «Con el círculo Escanear» (70 capturas): cuatro lugares y el círculo de 64 px medio apoyado (D846), con su degradé (D694 y D1023) y la etiqueta «Escanear» igual a las demás (D1129).';
const NUMERO = 'El número rojo de Amigos: las solicitudes de amistad sin contestar (D230). Muestra hasta 9 y después «9+»; el lector de pantalla dice la cantidad exacta.';
const FLUJO = 'En un paso de flujo no se marca ningún lugar: ninguno de los cuatro es la pantalla en la que está la persona.';
const CONTRASTE = 'El ícono blanco sobre el naranja del círculo da 3,48 a 1 en el extremo claro del degradé y 4,39 en el oscuro. D1023 afinó el extremo claro, que antes daba 2,96.';

// La barra se apoya en el borde de abajo de la pantalla. Este marco hace de
// pantalla y deja lugar arriba para el círculo, que sobresale 32 px.
const Pie = ({ activo, pendientes = 0, vivo = false }: { activo: LugarDeLaBarra | null; pendientes?: number; vivo?: boolean }) => {
  const [lugar, setLugar] = useState(activo);
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: 390, height: 132, overflow: 'hidden', borderRadius: 12, background: 'var(--bg)' }}>
      <BarraDeAbajo activo={vivo ? lugar : activo} pendientes={pendientes} textos={TEXTOS} alElegir={vivo ? setLugar : nada} alEscanear={nada} />
    </div>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'La barra de la app con el círculo de Escanear (inventario 16, n.º 1). Cambia el lugar marcado y el número rojo de Amigos.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con Inicio activo" estado="propuesto" origen={BARRA} nota={CONTRASTE}>
        <Pie activo="inicio" />
      </Variante>
      <Variante nombre="Con el número rojo" estado="propuesto" origen={NUMERO}>
        <Pie activo="mesas" pendientes={3} />
      </Variante>
      <Variante nombre="Con más de nueve" estado="propuesto" origen={NUMERO}>
        <Pie activo="amigos" pendientes={12} />
      </Variante>
      <Variante nombre="Sin lugar activo" estado="propuesto" origen={FLUJO}>
        <Pie activo={null} />
      </Variante>
    </Variantes>
  ),
};

type Controles = { activo: LugarDeLaBarra | 'ninguno'; pendientes: number };
const conControles = ({ activo, pendientes }: Controles) => (
  <Pie key={activo} activo={activo === 'ninguno' ? null : activo} pendientes={pendientes} vivo />
);

export const ConLugarActivo = {
  name: 'Con lugar activo',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: BARRA, nota: 'Los cuatro lugares se pueden tocar: el marcado cambia. ' + CONTRASTE },
  args: { activo: 'inicio', pendientes: 0 },
  render: conControles,
};

export const ConElNumeroRojo = {
  name: 'Con el número rojo',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: NUMERO },
  args: { activo: 'mesas', pendientes: 3 },
  render: conControles,
};

export const SinLugarActivo = {
  name: 'Sin lugar activo',
  parameters: { estado: 'propuesto', origen: FLUJO },
  render: () => <Pie activo={null} />,
};
