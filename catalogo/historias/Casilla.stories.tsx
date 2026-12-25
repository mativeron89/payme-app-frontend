import { Casilla, EnlaceDeCasilla } from '../../src/piezas/Casilla';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Casilla',
  parameters: {
    descripcion: 'Casilla (Checkbox). Para marcar una o varias opciones de una lista, o para aceptar algo antes de seguir.',
  },
  argTypes: {
    children: { name: 'texto', control: 'text' },
    disabled: { name: 'apagada', control: 'boolean' },
    error: { control: 'text' },
  },
};

// De dónde sale cada variante. La base es una sola: la casilla de Notas.
const BASE = 'Inventario 11.3, «Cuadrada llena» de las listas de Notas (D290): caja de 22 px con esquina de 7, borde gris de 2 px y, marcada, turquesa oscuro con la tilde blanca.';
const OTRAS = 'La app tiene otras dos casillas cuadradas: la del navegador (inventario 11.1; D1003 y D1234 piden la casilla, no su dibujo) y la que va en tarjeta en el ticket de un viaje (11.2).';
const APAGADA = 'Derivada de la casilla de Notas con el 60 % de opacidad de los controles apagados de la app; la app no tiene este formato.';
const CON_ERROR = 'Derivada de la casilla de Notas con el marrón que usan los campos de Entrar cuando algo falta (inventario 10.1 y 13.6); la app no tiene una casilla con error.';
const LARGO = 'El texto ocupa los renglones que necesite y la caja queda arriba, como en las casillas de Crea tu cuenta (inventario 11.1).';
const ENLACE = 'El enlace dentro del texto sale de las casillas de Crea tu cuenta (inventario 11.1), con el turquesa oscuro de los enlaces de la app en lugar del azul del navegador que tienen hoy. Tocar el enlace no marca la casilla.';
const FOCO = 'El anillo azul de 2 px de los controles de la app, alrededor de la caja.';

const lleno = { flex: '1 1 100%', minWidth: 0 } as const;
const TEXTO_LARGO = 'Llevar protector solar, repelente y una muda de ropa para la tarde en la playa';

type Args = { children: string; disabled: boolean; error: string };
const Probador = ({ children, disabled, error }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={error ? 'Con error' : disabled ? 'Apagada' : 'Casilla'} estado="propuesto" origen={error ? CON_ERROR : disabled ? APAGADA : BASE}>
      <div style={lleno}>
        <Casilla disabled={disabled} error={error || undefined}>{children}</Casilla>
      </div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Todas salen de una sola casilla, la cuadrada llena de Notas (inventario 11.3, D290). ' + OTRAS + ' La app no usa la casilla a medias (indeterminada), así que no está.',
  },
  render: () => (
    <Variantes>
      <Variante nombre="Sin marcar" estado="propuesto" origen={BASE}>
        <div style={lleno}><Casilla>Fruta</Casilla></div>
      </Variante>
      <Variante nombre="Marcada" estado="propuesto" origen={BASE}>
        <div style={lleno}><Casilla defaultChecked>Hielo</Casilla></div>
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={APAGADA}>
        <div style={lleno}>
          <Casilla disabled>Tortillas</Casilla>
          <Casilla disabled defaultChecked>Hielo</Casilla>
        </div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={CON_ERROR}>
        <div style={lleno}><Casilla error="Marca la casilla para seguir.">Declaro que tengo 18 años o más.</Casilla></div>
      </Variante>
      <Variante nombre="Con texto largo" estado="propuesto" origen={LARGO}>
        <div style={lleno}><Casilla>{TEXTO_LARGO}</Casilla></div>
      </Variante>
      <Variante nombre="Con enlace" estado="propuesto" origen={ENLACE}>
        <div style={lleno}>
          <Casilla>He leído y acepto los <EnlaceDeCasilla href="#terminos">Términos de Uso</EnlaceDeCasilla>.</Casilla>
        </div>
      </Variante>
    </Variantes>
  ),
};

export const SinMarcar = {
  name: 'Sin marcar',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: BASE + ' ' + OTRAS },
  args: { children: 'Fruta', disabled: false, error: '' },
  render: Probador,
};

export const Marcada = {
  name: 'Marcada',
  parameters: { estado: 'propuesto', origen: BASE },
  render: () => (
    <div style={{ maxWidth: 390 }}>
      <Variante nombre="Marcada" estado="propuesto" origen={BASE}>
        <div style={lleno}>
          <Casilla defaultChecked>Hielo</Casilla>
          <Casilla defaultChecked>Fruta</Casilla>
          <Casilla>Tortillas</Casilla>
        </div>
      </Variante>
    </div>
  ),
};

export const Apagada = {
  name: 'Apagada',
  parameters: { estado: 'propuesto', origen: APAGADA },
  render: () => (
    <Variantes>
      <Variante nombre="Apagada, sin marcar" estado="propuesto" origen={APAGADA}>
        <div style={lleno}><Casilla disabled>Tortillas</Casilla></div>
      </Variante>
      <Variante nombre="Apagada, marcada" estado="propuesto" origen={APAGADA}>
        <div style={lleno}><Casilla disabled defaultChecked>Hielo</Casilla></div>
      </Variante>
    </Variantes>
  ),
};

export const ConError = {
  name: 'Con error',
  parameters: { estado: 'propuesto', origen: CON_ERROR },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Con error, sin marcar" estado="propuesto" origen={CON_ERROR} nota="El mensaje dice qué falta y se lee junto con la casilla.">
        <div style={lleno}><Casilla error="Marca la casilla para seguir.">Declaro que tengo 18 años o más.</Casilla></div>
      </Variante>
    </Variantes>
  ),
};

export const ConTextoLargo = {
  name: 'Con texto largo',
  parameters: { estado: 'propuesto', origen: LARGO },
  render: () => (
    <Variantes>
      <Variante nombre="En un teléfono angosto" estado="propuesto" origen={LARGO} ancho={260}>
        <div style={lleno}><Casilla>{TEXTO_LARGO}</Casilla></div>
      </Variante>
      <Variante nombre="Con lugar de sobra" estado="propuesto" origen={LARGO}>
        <div style={lleno}><Casilla defaultChecked>{TEXTO_LARGO}</Casilla></div>
      </Variante>
    </Variantes>
  ),
};

export const ConEnlace = {
  name: 'Con enlace',
  parameters: { estado: 'propuesto', origen: ENLACE },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Con un enlace dentro del texto" estado="propuesto" origen={ENLACE}>
        <div style={lleno}>
          <Casilla>He leído y acepto los <EnlaceDeCasilla href="#terminos">Términos de Uso</EnlaceDeCasilla>.</Casilla>
          <Casilla defaultChecked>He leído el <EnlaceDeCasilla href="#aviso">Aviso de Privacidad</EnlaceDeCasilla>.</Casilla>
        </div>
      </Variante>
    </Variantes>
  ),
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Cada estado sale de cómo se comportan hoy los controles de la app.' },
  render: () => (
    <Variantes>
      <Variante nombre="En reposo" estado="propuesto" origen={BASE}>
        <div style={lleno}><Casilla>Fruta</Casilla></div>
      </Variante>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen={FOCO}>
        <Forzado estado="foco">
          <div style={lleno}><Casilla>Fruta</Casilla></div>
        </Forzado>
      </Variante>
      <Variante nombre="Marcada" estado="propuesto" origen={BASE}>
        <div style={lleno}><Casilla defaultChecked>Fruta</Casilla></div>
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={APAGADA}>
        <div style={lleno}><Casilla disabled>Fruta</Casilla></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={CON_ERROR}>
        <div style={lleno}><Casilla error="Marca la casilla para seguir.">Fruta</Casilla></div>
      </Variante>
    </Variantes>
  ),
};
