import { useState, type ReactNode } from 'react';
import { BarraDeAbajo, type AccionDeLaBarra, type CentroDeLaBarra, type LugarDeLaBarra, type TextosDeLaBarra } from '../../src/piezas/BarraDeAbajo';
import { Importe } from '../../src/piezas/Importe';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Barra de abajo',
  parameters: {
    descripcion: 'Barra de abajo (Bottom navigation). Los cuatro lugares de la app y, al centro, el círculo de Escanear. En un paso de flujo el círculo cambia a «Continuar»; en la mesa lo reemplaza un botón ancho. Es una pieza nueva, con las mismas medidas que tiene la barra en la app.',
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

const CONTINUAR = 'Inventario 16, n.º 2, «Con el círculo Continuar» (14 capturas): en los pasos de escanear y de crear la mesa el círculo cambia de acción y ningún lugar se marca. La etiqueta va en el mismo peso que las demás (D1135).';
const CONTINUAR_MIDE = 'En la app este círculo mide 56 px y lleva el naranja liso de la marca; el de Escanear mide 64 px y lleva degradé (D846). El inventario lo anota como diferencia entre los dos.';
const APAGADO = 'El mismo círculo cuando todavía falta algo para seguir: queda en la barra, más claro, y no se puede tocar.';
const ANCHA = 'Inventario 16, n.º 3, «Con botón ancho» (11 capturas): en la mesa un botón ancho reemplaza al círculo y quedan los cuatro lugares.';
const MI_PARTE = 'Inventario 16, n.º 4, «Con monto y botón ancho»: arriba del botón va «Mi parte» con su importe. El lector de pantalla lo anuncia cuando cambia.';

// La barra se apoya en el borde de abajo de la pantalla. Este marco hace de
// pantalla y deja lugar arriba para el círculo, que sobresale 32 px.
const Pie = ({ activo, pendientes = 0, vivo = false }: { activo: LugarDeLaBarra | null; pendientes?: number; vivo?: boolean }) => {
  const [lugar, setLugar] = useState(activo);
  return (
    <div style={{ position: 'relative', width: '100%', height: 132, overflow: 'hidden', borderRadius: 12, background: 'var(--bg)' }}>
      <BarraDeAbajo activo={vivo ? lugar : activo} pendientes={pendientes} textos={TEXTOS} alElegir={vivo ? setLugar : nada} alEscanear={nada} />
    </div>
  );
};

// En un paso de flujo: el círculo con otra acción, o el botón ancho de la mesa.
const DE_FLUJO: CentroDeLaBarra = { etiqueta: 'Continuar', icono: 'arrow-right', alTocar: nada };
const DE_MESA: AccionDeLaBarra = { etiqueta: 'Continuar', alTocar: nada };
const MiParte = ({ centavos }: { centavos: number }) => (
  <>
    <span>Mi parte · 2 platos</span>
    <Importe centavos={centavos} tamano="mediano" />
  </>
);
const PieDeFlujo = ({ centro, accion, arriba, alto = 132 }: { centro?: CentroDeLaBarra; accion?: AccionDeLaBarra; arriba?: ReactNode; alto?: number }) => (
  <div style={{ position: 'relative', width: '100%', height: alto, overflow: 'hidden', borderRadius: 12, background: 'var(--bg)' }}>
    <BarraDeAbajo activo={null} textos={TEXTOS} alElegir={nada} alEscanear={nada} centro={centro} accion={accion} arriba={arriba} />
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'La barra de la app con el círculo de Escanear (inventario 16, n.º 1). Cambia el lugar marcado y el número rojo de Amigos.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con Inicio activo" estado="propuesto" origen={BARRA} nota={CONTRASTE} telefono={375}>
        <Pie activo="inicio" />
      </Variante>
      <Variante nombre="Con el número rojo" estado="propuesto" origen={NUMERO} telefono={375}>
        <Pie activo="mesas" pendientes={3} />
      </Variante>
      <Variante nombre="Con más de nueve" estado="propuesto" origen={NUMERO} telefono={375}>
        <Pie activo="amigos" pendientes={12} />
      </Variante>
      <Variante nombre="Sin lugar activo" estado="propuesto" origen={FLUJO} telefono={375}>
        <Pie activo={null} />
      </Variante>
      <Variante nombre="Con «Continuar»" estado="propuesto" origen={CONTINUAR} nota={CONTINUAR_MIDE} telefono={375}>
        <PieDeFlujo centro={DE_FLUJO} />
      </Variante>
      <Variante nombre="Con «Continuar» apagado" estado="propuesto" origen={APAGADO} telefono={375}>
        <PieDeFlujo centro={{ ...DE_FLUJO, apagado: true }} />
      </Variante>
      <Variante nombre="Con botón ancho" estado="propuesto" origen={ANCHA} telefono={375}>
        <PieDeFlujo accion={DE_MESA} alto={168} />
      </Variante>
      <Variante nombre="Con «Mi parte» y botón ancho" estado="propuesto" origen={MI_PARTE} telefono={375}>
        <PieDeFlujo accion={DE_MESA} arriba={<MiParte centavos={27750} />} alto={212} />
      </Variante>
    </Variantes>
  ),
};

type Controles = { activo: LugarDeLaBarra | 'ninguno'; pendientes: number };
const conControles = ({ activo, pendientes }: Controles) => (
  <Telefono ancho={375}><Pie key={activo} activo={activo === 'ninguno' ? null : activo} pendientes={pendientes} vivo /></Telefono>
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
  render: () => <Telefono ancho={375}><Pie activo={null} /></Telefono>,
};

export const ConContinuar = {
  name: 'Con «Continuar»',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: CONTINUAR, nota: CONTINUAR_MIDE },
  args: { etiqueta: 'Continuar', apagado: false, ocupado: false },
  argTypes: {
    activo: { table: { disable: true } },
    pendientes: { table: { disable: true } },
    etiqueta: { name: 'etiqueta', control: 'text' },
    apagado: { name: 'apagado', control: 'boolean' },
    ocupado: { name: 'guardando', control: 'boolean' },
  },
  render: ({ etiqueta, apagado, ocupado }: { etiqueta: string; apagado: boolean; ocupado: boolean }) => (
    <Telefono ancho={375}>
      <PieDeFlujo centro={{ ...DE_FLUJO, etiqueta, apagado, ocupado }} />
    </Telefono>
  ),
};

export const ConBotonAncho = {
  name: 'Con botón ancho',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ANCHA },
  args: { etiqueta: 'Continuar', apagada: false },
  argTypes: {
    activo: { table: { disable: true } },
    pendientes: { table: { disable: true } },
    etiqueta: { name: 'etiqueta', control: 'text' },
    apagada: { name: 'apagado', control: 'boolean' },
  },
  render: ({ etiqueta, apagada }: { etiqueta: string; apagada: boolean }) => (
    <Telefono ancho={375}>
      <PieDeFlujo accion={{ ...DE_MESA, etiqueta, apagada }} alto={168} />
    </Telefono>
  ),
};

export const ConMiParteYBotonAncho = {
  name: 'Con «Mi parte» y botón ancho',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: MI_PARTE },
  args: { centavos: 27750 },
  argTypes: {
    activo: { table: { disable: true } },
    pendientes: { table: { disable: true } },
    centavos: { name: 'mi parte, en centavos', control: { type: 'number', min: 0, step: 50 } },
  },
  render: ({ centavos }: { centavos: number }) => (
    <Telefono ancho={375}>
      <PieDeFlujo accion={DE_MESA} arriba={<MiParte centavos={centavos} />} alto={212} />
    </Telefono>
  ),
};
