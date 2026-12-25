import { useState } from 'react';
import { PanelDePestana, type Pestana, Pestanas } from '../../src/piezas/Pestanas';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Pestañas',
  parameters: {
    descripcion: 'Pestañas (Tabs). Para pasar entre dos o tres vistas de una misma pantalla sin salir de ella.',
  },
  argTypes: {
    elegida: { name: 'la elegida', control: 'inline-radio', options: ['pago', 'estadisticas', 'viajes'] },
  },
};

const SOLAPA = 'Inventario 8.1, la solapa pegada a la tarjeta de Inicio, Amigos y el Balance del viaje (la más usada: 68 veces; D283 «en negrita» y D299): 40 px de alto, letra de 15 px, la elegida en blanco sobre el azul del encabezado.';
const OTRAS = 'Las cuatro barras de segmentos de la app (inventario 8.2 a 8.5) son otro componente: Segmentos.';
const NUMERO = 'Inventario 12.11, el número azul de «Solicitudes» en Amigos (sin decisión encontrada): círculo de 18 px, azul marino, con el número blanco de 12 px en negrita. En la app cuelga 7 px por encima de la solapa (el inventario anota que en Amigos queda por encima de su pestaña); aquí va dentro, a 6 px del texto.';
const ANGOSTO_CON_NUMERO = 'Derivado: el nombre y el número van en un solo renglón y no entran en un tercio de la pantalla. La pestaña con número toma el ancho de su texto y las otras dos se reparten el resto.';
const NUMERO_SIN_ELEGIR = 'Derivado del 12.11: sobre el azul del encabezado el círculo azul no se ve y en la app queda el número suelto. En la pestaña sin elegir va blanco con el número azul.';
const DOS = SOLAPA + ' Con dos pestañas, cada una ocupa la mitad, como en Amigos.';
const TARJETA = 'La tarjeta blanca que cuelga de la solapa pierde la esquina que queda debajo de la elegida cuando ésa es la primera o la última, como en Inicio.';
const TECLADO = 'Derivado: en la app cada solapa se alcanza con el tabulador. Aquí el tabulador entra a la elegida, las flechas izquierda y derecha pasan a la de al lado y la eligen, e Inicio y Fin van a la primera y a la última. El anillo turquesa del foco es el de las solapas de hoy.';

const TRES = [{ id: 'pago', etiqueta: 'Pago' }, { id: 'estadisticas', etiqueta: 'Estadísticas' }, { id: 'viajes', etiqueta: 'Viajes' }];
const DOS_PESTANAS = [{ id: 'amigos', etiqueta: 'Amigos' }, { id: 'grupos', etiqueta: 'Grupos' }];
const conNumero = (cantidad: number): Pestana[] => [
  { id: 'amigos', etiqueta: 'Amigos' },
  { id: 'grupos', etiqueta: 'Grupos' },
  { id: 'solicitudes', etiqueta: 'Solicitudes', cantidad, nombreDeLaCantidad: cantidad + ' pendientes' },
];
const CONTENIDO: Record<string, string> = {
  pago: 'Tu mesa abierta y los accesos para unirte a otra.',
  estadisticas: 'Cuánto gastaste este mes y en qué.',
  viajes: 'Tus viajes y lo que falta arreglar en cada uno.',
  amigos: 'Las personas con las que compartes mesas.',
  grupos: 'Tus grupos para invitar a todos de una vez.',
  solicitudes: 'Quienes te pidieron ser tus amigos.',
};
// Las solapas van sobre el azul del encabezado, con su tarjeta debajo.
const encabezado = { flex: '1 1 100%', minWidth: 0, padding: '16px 16px 20px', borderRadius: 12, background: 'var(--navy)' } as const;

// El grupo recuerda la pestaña elegida para poder probarlo.
const Solapas = ({ pestanas, inicial, prefijo }: { pestanas: Pestana[]; inicial: string; prefijo: string }) => {
  const [elegida, setElegida] = useState(inicial);
  const ultima = pestanas.length - 1;
  return (
    <div style={encabezado}>
      <Pestanas nombre="Secciones" prefijo={prefijo} pestanas={pestanas} elegida={elegida} alElegir={setElegida} conPaneles />
      {pestanas.map((pestana, i) => (
        <PanelDePestana
          key={pestana.id}
          prefijo={prefijo}
          id={pestana.id}
          elegida={elegida}
          costura={i === 0 ? 'izquierda' : i === ultima ? 'derecha' : undefined}
        >
          {CONTENIDO[pestana.id]}
        </PanelDePestana>
      ))}
    </div>
  );
};

// Para probar con los controles: cuál de las tres está elegida.
const Probador = ({ elegida }: { elegida: string }) => (
  <div style={{ maxWidth: 414 }}>
    <Variante nombre="Tres pestañas" estado="propuesto" origen={SOLAPA} nota={TARJETA}>
      <Solapas key={elegida} prefijo="tres" pestanas={TRES} inicial={elegida} />
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Todas salen de la solapa pegada a la tarjeta (inventario 8.1, D283 y D299). ' + OTRAS,
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Dos pestañas" estado="propuesto" origen={DOS} telefono={375}>
        <Solapas prefijo="todas-dos" pestanas={DOS_PESTANAS} inicial="amigos" />
      </Variante>
      <Variante nombre="Tres pestañas" estado="propuesto" origen={SOLAPA} telefono={375}>
        <Solapas prefijo="todas-tres" pestanas={TRES} inicial="pago" />
      </Variante>
      <Variante nombre="La elegida, en el medio" estado="propuesto" origen={SOLAPA + ' ' + TARJETA} telefono={375}>
        <Solapas prefijo="todas-medio" pestanas={TRES} inicial="estadisticas" />
      </Variante>
      <Variante nombre="La elegida, al final" estado="propuesto" origen={TARJETA} telefono={375}>
        <Solapas prefijo="todas-final" pestanas={TRES} inicial="viajes" />
      </Variante>
      <Variante nombre="Con número, en la pestaña elegida" estado="propuesto" origen={NUMERO} telefono={375}>
        <Solapas prefijo="todas-numero" pestanas={conNumero(2)} inicial="solicitudes" />
      </Variante>
      <Variante nombre="Con número, en una pestaña sin elegir" estado="propuesto" origen={NUMERO_SIN_ELEGIR} telefono={375}>
        <Solapas prefijo="todas-numero-fuera" pestanas={conNumero(2)} inicial="amigos" />
      </Variante>
    </Variantes>
  ),
};

export const DosPestanas = {
  name: 'Dos pestañas',
  parameters: { estado: 'propuesto', origen: DOS },
  render: () => (
    <div style={{ maxWidth: 414 }}>
      <Variante nombre="Dos pestañas" estado="propuesto" origen={DOS} nota="Toca la otra pestaña para cambiar de vista.">
        <Solapas prefijo="dos" pestanas={DOS_PESTANAS} inicial="amigos" />
      </Variante>
    </div>
  ),
};

export const TresPestanas = {
  name: 'Tres pestañas',
  parameters: { estado: 'propuesto', origen: SOLAPA + ' ' + OTRAS },
  tags: ['controles'],
  args: { elegida: 'pago' },
  render: Probador,
};

export const LaElegida = {
  name: 'La elegida',
  parameters: { estado: 'propuesto', origen: SOLAPA },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="La primera" estado="propuesto" origen={TARJETA} telefono={375}>
        <Solapas prefijo="elegida-primera" pestanas={TRES} inicial="pago" />
      </Variante>
      <Variante nombre="La del medio" estado="propuesto" origen={TARJETA} telefono={375}>
        <Solapas prefijo="elegida-medio" pestanas={TRES} inicial="estadisticas" />
      </Variante>
      <Variante nombre="La última" estado="propuesto" origen={TARJETA} telefono={375}>
        <Solapas prefijo="elegida-ultima" pestanas={TRES} inicial="viajes" />
      </Variante>
      <Variante nombre="En un teléfono de 320 px" estado="propuesto" origen="Las pestañas se reparten el ancho en partes iguales y el nombre va en un solo renglón, como hoy: en el teléfono más angosto «Estadísticas» entra justo." telefono={320}>
        <Solapas prefijo="elegida-angosto" pestanas={TRES} inicial="estadisticas" />
      </Variante>
    </Variantes>
  ),
};

export const ConTeclado = {
  name: 'Con teclado',
  parameters: { estado: 'propuesto', origen: TECLADO },
  render: () => (
    <div style={{ maxWidth: 414 }}>
      <Variante
        nombre="Con teclado"
        estado="propuesto"
        origen={TECLADO}
        nota="Para probarlo: entra con el tabulador y usa las flechas izquierda y derecha, Inicio y Fin."
      >
        <Solapas prefijo="teclado" pestanas={TRES} inicial="pago" />
      </Variante>
    </div>
  ),
};

export const ConNumero = {
  name: 'Con número',
  parameters: { estado: 'propuesto', origen: NUMERO },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="En la pestaña elegida" estado="propuesto" origen={NUMERO} telefono={375}>
        <Solapas prefijo="numero-elegida" pestanas={conNumero(2)} inicial="solicitudes" />
      </Variante>
      <Variante nombre="En una pestaña sin elegir" estado="propuesto" origen={NUMERO_SIN_ELEGIR} telefono={375}>
        <Solapas prefijo="numero-fuera" pestanas={conNumero(2)} inicial="amigos" />
      </Variante>
      <Variante nombre="Con dos cifras" estado="propuesto" origen={NUMERO + ' Con dos cifras el círculo se estira.'} telefono={375}>
        <Solapas prefijo="numero-dos" pestanas={conNumero(12)} inicial="amigos" />
      </Variante>
      <Variante nombre="En cero" estado="propuesto" origen="Inventario 12.11: en cero el número no se muestra, como en la app." telefono={375}>
        <Solapas prefijo="numero-cero" pestanas={conNumero(0)} inicial="amigos" />
      </Variante>
      <Variante nombre="En un teléfono de 320 px" estado="propuesto" origen={NUMERO + ' ' + ANGOSTO_CON_NUMERO} telefono={320}>
        <Solapas prefijo="numero-angosto" pestanas={conNumero(2)} inicial="solicitudes" />
      </Variante>
    </Variantes>
  ),
};
