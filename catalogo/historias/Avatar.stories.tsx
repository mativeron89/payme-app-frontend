import { useState } from 'react';
import { Avatar, GrupoDeAvatares, type TamanoDeAvatar } from '../../src/piezas/Avatar';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Avatar',
  parameters: {
    descripcion: 'Avatar (Avatar). El círculo con las iniciales o la foto de una persona, solo o apilado con los de su grupo.',
  },
  argTypes: {
    nombre: { control: 'text' },
    tamano: { name: 'tamaño', control: 'inline-radio', options: ['chico', 'mediano', 'grande'] },
    orden: { name: 'orden de llegada', control: { type: 'range', min: 0, max: 7, step: 1 } },
  },
};

const INICIALES = 'Inventario 9.6, el círculo con iniciales de las filas de persona (D944): 42 px, letra de 15 en negrita. Sin color por persona lleva los de la marca, celeste con letra azul, como en la fila de amigos.';
const COLOR = 'Inventario 12.9, las fichas de la mesa (D1056 y D1079): ocho tonos que se reparten por orden de llegada, todos legibles con letra blanca. El círculo de 42 px de hoy elige entre seis colores según el nombre; aquí se toma la paleta de las fichas, la última decidida.';
const TAMANOS = 'Tres tamaños que la app ya usa: 24 px (las fichas de quién está en la mesa, inventario 12.9), 42 px (la fila de persona, 9.6) y 84 px (el perfil). Dentro de la mesa las fichas miden 20 px.';
const GRUPO = 'Inventario 12.9: las fichas de la mesa se pisan 4 px, con un borde blanco entre una y otra, y «+N» en gris por las que no entran.';
const TU = 'Inventario 12.9: tu ficha dice «Tú» en lugar de tus iniciales (D1056).';
const FOTO = 'La foto de la cuenta en las filas de amigos (inventario 9.6): llena el círculo de 42 px, recortada sin deformarse; las iniciales quedan debajo por si la foto no carga. La de la muestra es un dibujo hecho en el momento: no es la foto de nadie.';
const FOTO_EN_TAMANOS = 'Derivado: la app muestra la foto sólo a 42 px. A 24 y a 84 px se recorta igual.';
const FALTA = 'Inventario 12.9, la ficha de rayas de la mesa: borde de rayas gris de 1,5 px, fondo blanco y un «?» gris por cada persona esperada que todavía no se sumó («Se sumaron 2 de 4»).';
const FALTA_CON_INICIALES = 'Derivado de la ficha de rayas: con las iniciales de la persona en lugar del «?», para quien ya se sabe quién es. La app sólo la usa con «?».';

const PERSONAS = ['Ana López', 'Luis Pérez', 'Valentina Ríos', 'Carla Méndez', 'Diego Torres', 'Sofía Fernández', 'Pablo Núñez', 'Nicolás Salas']
  .map((nombre, orden) => ({ nombre, orden }));
const NOMBRE_DE_TAMANO: Record<TamanoDeAvatar, string> = { chico: 'Chico, 24 px', mediano: 'Mediano, 42 px', grande: 'Grande, 84 px' };
const TODOS: TamanoDeAvatar[] = ['chico', 'mediano', 'grande'];

// Dos que se sumaron y dos que faltan, como «Se sumaron 2 de 4».
const EN_LA_MESA = [...PERSONAS.slice(0, 2), { nombre: '?', falta: true }, { nombre: '?', falta: true }];

// La foto de la muestra es un dibujo hecho en el momento, con un fondo, una
// cabeza y unos hombros de color: ninguna foto real entra al catálogo.
const COLORES = [['#bfe3e0', '#e8b98f', '#0f6f78'], ['#f3d9b8', '#b9835a', '#101e3b'], ['#d9d4ef', '#f0c8a8', '#b4462f']] as const;
function dibujo(quien: number): string {
  const [fondo, piel, ropa] = COLORES[quien % COLORES.length]!;
  const lienzo = document.createElement('canvas');
  lienzo.width = 168;
  lienzo.height = 168;
  const pincel = lienzo.getContext('2d');
  if (!pincel) return '';
  pincel.fillStyle = fondo;
  pincel.fillRect(0, 0, 168, 168);
  pincel.fillStyle = ropa;
  pincel.beginPath();
  pincel.ellipse(84, 178, 64, 62, 0, 0, Math.PI * 2);
  pincel.fill();
  pincel.fillStyle = piel;
  pincel.beginPath();
  pincel.arc(84, 72, 34, 0, Math.PI * 2);
  pincel.fill();
  return lienzo.toDataURL('image/png');
}
const Retrato = ({ nombre, quien, tamano }: { nombre: string; quien: number; tamano?: TamanoDeAvatar }) => {
  const [foto] = useState(() => dibujo(quien));
  return <Avatar nombre={nombre} foto={foto} tamano={tamano} />;
};

type Args = { nombre: string; tamano: TamanoDeAvatar };
const Probador = ({ nombre, tamano }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={'Iniciales · ' + NOMBRE_DE_TAMANO[tamano]} estado="propuesto" origen={INICIALES} fondo="var(--surface)">
      <Avatar nombre={nombre} tamano={tamano} />
    </Variante>
  </div>
);
const ProbadorDeColor = ({ nombre, tamano, orden }: Args & { orden: number }) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={'Con color por persona · tono ' + (orden + 1) + ' de 8'} estado="propuesto" origen={COLOR} fondo="var(--surface)">
      <Avatar nombre={nombre} tamano={tamano} orden={orden} />
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'El círculo es el de las filas de persona (inventario 9.6); los colores, el tamaño chico y el grupo apilado salen de las fichas de la mesa (12.9, D1056 y D1079). La foto sale de la fila de amigos (9.6) y la ficha de rayas, de la mesa (12.9).',
  },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Iniciales" estado="propuesto" origen={INICIALES} fondo="var(--surface)">
        <Avatar nombre="Ana López" />
        <Avatar nombre="Sofía" />
      </Variante>
      <Variante nombre="Con color por persona" estado="propuesto" origen={COLOR} fondo="var(--surface)">
        {PERSONAS.map((persona) => <Avatar key={persona.nombre} nombre={persona.nombre} orden={persona.orden} />)}
      </Variante>
      <Variante nombre="Tamaños" estado="propuesto" origen={TAMANOS} fondo="var(--surface)">
        {TODOS.map((tamano) => <Avatar key={tamano} nombre="Ana López" orden={0} tamano={tamano} />)}
      </Variante>
      <Variante nombre="Grupo apilado" estado="propuesto" origen={GRUPO} fondo="var(--surface)">
        <GrupoDeAvatares nombre="3 personas en la mesa" personas={PERSONAS.slice(0, 3)} />
        <GrupoDeAvatares nombre="8 personas en la mesa" personas={PERSONAS} maximo={4} />
      </Variante>
      <Variante nombre="«Tú»" estado="propuesto" origen={TU} fondo="var(--surface)">
        <Avatar nombre="Ana López" iniciales="Tú" orden={0} tamano="chico" />
        <Avatar nombre="Ana López" iniciales="Tú" orden={0} />
      </Variante>
      <Variante nombre="Con foto" estado="propuesto" origen={FOTO} fondo="var(--surface)">
        <Retrato nombre="Ana López" quien={0} />
        <Retrato nombre="Luis Pérez" quien={1} />
        <Retrato nombre="Valentina Ríos" quien={2} />
      </Variante>
      <Variante nombre="Fichas «falta»" estado="propuesto" origen={FALTA} fondo="var(--surface)">
        <Avatar nombre="Falta sumarse" iniciales="?" falta tamano="chico" />
        <GrupoDeAvatares nombre="Se sumaron 2 de 4" personas={EN_LA_MESA} />
      </Variante>
    </Variantes>
  ),
};

export const Iniciales = {
  name: 'Iniciales',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: INICIALES },
  args: { nombre: 'Ana López', tamano: 'mediano' },
  render: Probador,
};

export const ConColorPorPersona = {
  name: 'Con color por persona',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: COLOR },
  args: { nombre: 'Luis Pérez', tamano: 'mediano', orden: 1 },
  render: ProbadorDeColor,
};

export const LosOchoTonos = {
  name: 'Los ocho tonos',
  parameters: { estado: 'propuesto', origen: COLOR },
  render: () => (
    <Variantes columna={150}>
      {PERSONAS.map((persona) => (
        <Variante key={persona.nombre} nombre={'Tono ' + (persona.orden + 1) + ' · ' + persona.nombre} estado="propuesto" origen={'La persona que llega en el lugar ' + (persona.orden + 1) + '.'} fondo="var(--surface)">
          <Avatar nombre={persona.nombre} orden={persona.orden} />
          <Avatar nombre={persona.nombre} orden={persona.orden} tamano="chico" />
        </Variante>
      ))}
    </Variantes>
  ),
};

export const Tamanos = {
  name: 'Tamaños',
  parameters: { estado: 'propuesto', origen: TAMANOS },
  render: () => (
    <Variantes>
      {TODOS.map((tamano) => (
        <Variante key={tamano} nombre={NOMBRE_DE_TAMANO[tamano]} estado="propuesto" origen={TAMANOS} fondo="var(--surface)">
          <Avatar nombre="Ana López" tamano={tamano} />
          <Avatar nombre="Ana López" orden={0} tamano={tamano} />
        </Variante>
      ))}
    </Variantes>
  ),
};

export const GrupoApilado = {
  name: 'Grupo apilado',
  parameters: { estado: 'propuesto', origen: GRUPO },
  render: () => (
    <Variantes>
      <Variante nombre="Entran todos" estado="propuesto" origen={GRUPO} fondo="var(--surface)">
        <GrupoDeAvatares nombre="3 personas en la mesa" personas={PERSONAS.slice(0, 3)} />
      </Variante>
      <Variante nombre="Con «+N»" estado="propuesto" origen={GRUPO} fondo="var(--surface)">
        <GrupoDeAvatares nombre="8 personas en la mesa" personas={PERSONAS} maximo={4} />
      </Variante>
      <Variante nombre="Sin color por persona" estado="propuesto" origen={GRUPO + ' Sin orden de llegada, todos llevan los colores de la marca.'} fondo="var(--surface)">
        <GrupoDeAvatares nombre="3 personas en el grupo" personas={[{ nombre: 'Ana López' }, { nombre: 'Luis Pérez' }, { nombre: 'Valentina Ríos' }]} />
      </Variante>
    </Variantes>
  ),
};

export const ConFoto = {
  name: 'Con foto',
  parameters: { estado: 'propuesto', origen: FOTO },
  render: () => (
    <Variantes>
      <Variante nombre="Con foto, 42 px" estado="propuesto" origen={FOTO} fondo="var(--surface)">
        <Retrato nombre="Ana López" quien={0} />
        <Retrato nombre="Luis Pérez" quien={1} />
        <Retrato nombre="Valentina Ríos" quien={2} />
      </Variante>
      <Variante nombre="En los tres tamaños" estado="propuesto" origen={FOTO_EN_TAMANOS} fondo="var(--surface)">
        {TODOS.map((tamano) => <Retrato key={tamano} nombre="Ana López" quien={0} tamano={tamano} />)}
      </Variante>
      <Variante nombre="Si la foto no carga" estado="propuesto" origen={FOTO + ' Sin foto se ven las iniciales.'} fondo="var(--surface)">
        <Avatar nombre="Ana López" foto="" />
        <Avatar nombre="Ana López" foto="" orden={0} />
      </Variante>
    </Variantes>
  ),
};

export const FichasFalta = {
  name: 'Fichas «falta»',
  parameters: { estado: 'propuesto', origen: FALTA },
  render: () => (
    <Variantes>
      <Variante nombre="Con «?»" estado="propuesto" origen={FALTA} fondo="var(--surface)">
        <Avatar nombre="Falta sumarse" iniciales="?" falta tamano="chico" />
        <Avatar nombre="Falta sumarse" iniciales="?" falta />
      </Variante>
      <Variante nombre="En el grupo: se sumaron 2 de 4" estado="propuesto" origen={FALTA + ' ' + GRUPO} fondo="var(--surface)">
        <GrupoDeAvatares nombre="Se sumaron 2 de 4" personas={EN_LA_MESA} />
      </Variante>
      <Variante nombre="Con iniciales" estado="propuesto" origen={FALTA_CON_INICIALES} fondo="var(--surface)">
        <Avatar nombre="Luis Pérez" falta tamano="chico" />
        <Avatar nombre="Luis Pérez" falta />
        <Avatar nombre="Luis Pérez" falta tamano="grande" />
      </Variante>
    </Variantes>
  ),
};
