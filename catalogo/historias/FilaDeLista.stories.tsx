import { useState, type ReactNode } from 'react';
import { FilaDeslizable } from '../../src/components/FilaDeslizable';
import { Avatar } from '../../src/piezas/Avatar';
import { FilaDeLista } from '../../src/piezas/FilaDeLista';
import { Tarjeta } from '../../src/piezas/Tarjeta';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Fila de lista',
  parameters: {
    descripcion: 'Fila de lista (List row). Un renglón con su nombre y, a los lados, lo que haga falta: un ícono, una flecha, un importe o un interruptor. Es una pieza nueva; las acciones al deslizar son las mismas de la app, sin copiar.',
  },
  argTypes: {
    titulo: { name: 'título', control: 'text' },
    detalle: { control: 'text' },
    importe: { control: 'text' },
  },
};

const nada = () => undefined;

const AVATAR = 'Inventario 9, n.º 6, «Persona, sin flecha» (21 usos en 6 capturas): el avatar con las iniciales y el nombre. En la lista de amigos va sólo el nombre (D944); el @ en gris debajo se ve en las solicitudes recibidas de Amigos. El avatar es el de la librería.';
const APAGADA = 'Variante derivada: la fila cuando lo que ofrece todavía no está disponible. Baja el contenido a la mitad, no responde y el lector de pantalla la anuncia como no disponible. La app no tiene este formato. Sin decisión encontrada.';

const FLECHA = 'Inventario 9, n.º 1, «Ícono, nombre y flecha larga»: la fila más usada de la app (33 veces), con 60 px de alto. Sin decisión encontrada.';
const ICONO = 'Inventario 9, n.º 1: el ícono de 16 px a la izquierda del nombre, como en Configuración. Sin decisión encontrada.';
const INTERRUPTOR = 'La fila de arriba con el interruptor azul de 48 por 44 px de «Tu itinerario» (inventario 11, n.º 7; D1230 pide que exista, no el dibujo). Toda la fila lo enciende y lo apaga.';
const IMPORTE = 'Derivada: la fila de arriba con el importe a la derecha, en la letra de los importes de las filas de mesa (inventario 9, n.º 5; D1062). La app no tiene este formato tal cual.';
const DESLIZAR = 'Al deslizar la fila hacia la izquierda aparecen «Información» y «Eliminar», como en Amigos (inventario 9, n.º 6; D239 y D944). Es el componente de la app.';
// La fila abierta se corre 192 px: de un nombre corto no queda nada a la vista.
const LARGO = 'Valentina Hernández Castillo';
const CORRIDA = 'El nombre queda cortado a la izquierda, como en la app.';

const Lista = ({ children }: { children: ReactNode }) => (
  <div style={{ width: '100%', maxWidth: 366 }}><Tarjeta relleno={false}>{children}</Tarjeta></div>
);

const ConInterruptor = ({ titulo = 'Mostrar en Inicio', detalle }: { titulo?: string; detalle?: string }) => {
  const [activo, setActivo] = useState(true);
  return <FilaDeLista titulo={titulo} detalle={detalle} interruptor={{ activo, alCambiar: setActivo }} />;
};

// Para verla abierta sin deslizar: `abierta` deja las dos acciones a la vista.
const Deslizable = ({ nombre, alInicio }: { nombre: string; alInicio: boolean }) => {
  const [abierta, setAbierta] = useState(alInicio);
  return (
    <FilaDeslizable abierta={abierta} onAbrir={() => setAbierta(true)} onCerrar={() => setAbierta(false)}
      nombre={nombre} onInformacion={nada} onEliminar={nada}>
      <FilaDeLista titulo={nombre} />
    </FilaDeslizable>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Una sola fila, la más usada de la app (inventario 9, n.º 1), con lo que cambia a los lados. Las filas van dentro de una tarjeta sin relleno y se separan con una línea.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con flecha" estado="propuesto" origen={FLECHA}>
        <Lista>
          <FilaDeLista titulo="Bloqueados" flecha onClick={nada} />
          <FilaDeLista titulo="Tutorial" flecha onClick={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Con ícono a la izquierda" estado="propuesto" origen={ICONO}>
        <Lista>
          <FilaDeLista titulo="Tarjetas" icono="card" flecha onClick={nada} />
          <FilaDeLista titulo="Avisos" icono="bell" flecha onClick={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Con interruptor" estado="propuesto" origen={INTERRUPTOR}>
        <Lista>
          <ConInterruptor />
        </Lista>
      </Variante>
      <Variante nombre="Con importe" estado="propuesto" origen={IMPORTE}>
        <Lista>
          <FilaDeLista titulo="Tacos El Güero" detalle="Ayer" importe="$450" />
          <FilaDeLista titulo="Cena del viernes" detalle="12 de diciembre" importe="$1,280" />
        </Lista>
      </Variante>
      <Variante nombre="Con avatar y segundo renglón" estado="propuesto" origen={AVATAR}>
        <Lista>
          <FilaDeLista titulo="Sofía Fernández" detalle="@sofia.fernandez" avatar={<Avatar nombre="Sofía Fernández" orden={1} decorativo />} />
          <FilaDeLista titulo="Leo Paz" detalle="@leopaz" avatar={<Avatar nombre="Leo Paz" orden={2} decorativo />} flecha onClick={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={APAGADA}>
        <Lista>
          <FilaDeLista titulo="Tarjetas" icono="card" flecha apagada onClick={nada} />
          <FilaDeLista titulo="Mostrar en Inicio" detalle="Disponible cuando el viaje tenga fechas" apagada interruptor={{ activo: false, alCambiar: nada }} />
        </Lista>
      </Variante>
      <Variante nombre="Con acciones al deslizar" estado="propuesto" origen={DESLIZAR + ' La segunda fila está deslizada. ' + CORRIDA} telefono={375} relleno={16}>
        <Tarjeta relleno={false}>
          <Deslizable nombre="Sofía Fernández" alInicio={false} />
          <Deslizable nombre={LARGO} alInicio />
        </Tarjeta>
      </Variante>
    </Variantes>
  ),
};

export const ConFlecha = {
  name: 'Con flecha',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: FLECHA },
  args: { titulo: 'Bloqueados', detalle: '' },
  argTypes: { importe: { table: { disable: true } } },
  render: ({ titulo, detalle }: { titulo: string; detalle: string }) => (
    <Lista><FilaDeLista titulo={titulo} detalle={detalle || undefined} flecha onClick={nada} /></Lista>
  ),
};

export const ConIconoALaIzquierda = {
  name: 'Con ícono a la izquierda',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ICONO },
  args: { titulo: 'Tarjetas', detalle: '' },
  argTypes: { importe: { table: { disable: true } } },
  render: ({ titulo, detalle }: { titulo: string; detalle: string }) => (
    <Lista><FilaDeLista titulo={titulo} detalle={detalle || undefined} icono="card" flecha onClick={nada} /></Lista>
  ),
};

export const ConElInterruptor = {
  name: 'Con interruptor',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: INTERRUPTOR },
  args: { titulo: 'Mostrar en Inicio', detalle: '' },
  argTypes: { importe: { table: { disable: true } } },
  render: ({ titulo, detalle }: { titulo: string; detalle: string }) => (
    <Lista><ConInterruptor titulo={titulo} detalle={detalle || undefined} /></Lista>
  ),
};

export const ConImporte = {
  name: 'Con importe',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: IMPORTE },
  args: { titulo: 'Tacos El Güero', detalle: 'Ayer', importe: '$450' },
  render: ({ titulo, detalle, importe }: { titulo: string; detalle: string; importe: string }) => (
    <Lista><FilaDeLista titulo={titulo} detalle={detalle || undefined} importe={importe} /></Lista>
  ),
};

export const ConAccionesAlDeslizar = {
  name: 'Con acciones al deslizar',
  parameters: { estado: 'propuesto', origen: DESLIZAR },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Cerrada" estado="propuesto" origen="Así se ve antes de deslizar. Se abre arrastrando la fila hacia la izquierda." telefono={375} relleno={16}>
        <Tarjeta relleno={false}><Deslizable nombre={LARGO} alInicio={false} /></Tarjeta>
      </Variante>
      <Variante nombre="Abierta" estado="propuesto" origen={'La fila corrida hacia la izquierda, con «Información» y «Eliminar» a la vista (D239 y D944). ' + CORRIDA + ' Se cierra deslizando de vuelta.'} telefono={375} relleno={16}>
        <Tarjeta relleno={false}><Deslizable nombre={LARGO} alInicio /></Tarjeta>
      </Variante>
    </Variantes>
  ),
};

export const ConAvatarYSegundoRenglon = {
  name: 'Con avatar y segundo renglón',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: AVATAR, nota: 'El avatar es dibujo: el lector de pantalla lee el nombre una sola vez, del título.' },
  args: { titulo: 'Sofía Fernández', detalle: '@sofia.fernandez' },
  argTypes: { importe: { table: { disable: true } } },
  render: ({ titulo, detalle }: { titulo: string; detalle: string }) => (
    <Lista><FilaDeLista titulo={titulo} detalle={detalle || undefined} avatar={<Avatar nombre={titulo} orden={1} decorativo />} /></Lista>
  ),
};

export const Apagada = {
  name: 'Apagada',
  parameters: { estado: 'propuesto', origen: APAGADA },
  render: () => (
    <Lista>
      <FilaDeLista titulo="Tarjetas" icono="card" flecha apagada onClick={nada} />
      <FilaDeLista titulo="Mostrar en Inicio" detalle="Disponible cuando el viaje tenga fechas" apagada interruptor={{ activo: false, alCambiar: nada }} />
    </Lista>
  ),
};
