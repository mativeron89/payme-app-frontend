import { useState } from 'react';
import { PanelDePestana, Pestanas } from '../../src/piezas/Pestanas';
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
const OTRAS = 'La app tiene además cuatro barras de segmentos (inventario 8.2 a 8.5; la de Estadísticas, 8.3, con D449).';
const DOS = SOLAPA + ' Con dos pestañas, cada una ocupa la mitad, como en Amigos.';
const TARJETA = 'La tarjeta blanca que cuelga de la solapa pierde la esquina que queda debajo de la elegida cuando ésa es la primera o la última, como en Inicio.';
const TECLADO = 'Derivado: en la app cada solapa se alcanza con el tabulador. Aquí el tabulador entra a la elegida, las flechas izquierda y derecha pasan a la de al lado y la eligen, e Inicio y Fin van a la primera y a la última. El anillo turquesa del foco es el de las solapas de hoy.';

const TRES = [{ id: 'pago', etiqueta: 'Pago' }, { id: 'estadisticas', etiqueta: 'Estadísticas' }, { id: 'viajes', etiqueta: 'Viajes' }];
const DOS_PESTANAS = [{ id: 'amigos', etiqueta: 'Amigos' }, { id: 'grupos', etiqueta: 'Grupos' }];
const CONTENIDO: Record<string, string> = {
  pago: 'Tu mesa abierta y los accesos para unirte a otra.',
  estadisticas: 'Cuánto gastaste este mes y en qué.',
  viajes: 'Tus viajes y lo que falta arreglar en cada uno.',
  amigos: 'Las personas con las que compartes mesas.',
  grupos: 'Tus grupos para invitar a todos de una vez.',
};
// Las solapas van sobre el azul del encabezado, con su tarjeta debajo.
const encabezado = { flex: '1 1 100%', minWidth: 0, padding: '16px 16px 20px', borderRadius: 12, background: 'var(--navy)' } as const;

// El grupo recuerda la pestaña elegida para poder probarlo.
const Solapas = ({ pestanas, inicial, prefijo }: { pestanas: typeof TRES; inicial: string; prefijo: string }) => {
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
    <Variantes columna={360}>
      <Variante nombre="Dos pestañas" estado="propuesto" origen={DOS}>
        <Solapas prefijo="todas-dos" pestanas={DOS_PESTANAS} inicial="amigos" />
      </Variante>
      <Variante nombre="Tres pestañas" estado="propuesto" origen={SOLAPA}>
        <Solapas prefijo="todas-tres" pestanas={TRES} inicial="pago" />
      </Variante>
      <Variante nombre="La elegida, en el medio" estado="propuesto" origen={SOLAPA + ' ' + TARJETA}>
        <Solapas prefijo="todas-medio" pestanas={TRES} inicial="estadisticas" />
      </Variante>
      <Variante nombre="La elegida, al final" estado="propuesto" origen={TARJETA}>
        <Solapas prefijo="todas-final" pestanas={TRES} inicial="viajes" />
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
    <Variantes columna={360}>
      <Variante nombre="La primera" estado="propuesto" origen={TARJETA}>
        <Solapas prefijo="elegida-primera" pestanas={TRES} inicial="pago" />
      </Variante>
      <Variante nombre="La del medio" estado="propuesto" origen={TARJETA}>
        <Solapas prefijo="elegida-medio" pestanas={TRES} inicial="estadisticas" />
      </Variante>
      <Variante nombre="La última" estado="propuesto" origen={TARJETA}>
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
