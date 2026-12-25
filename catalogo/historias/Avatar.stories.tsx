import { Avatar, GrupoDeAvatares, type TamanoDeAvatar } from '../../src/piezas/Avatar';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Avatar',
  parameters: {
    descripcion: 'Avatar (Avatar). El círculo con las iniciales de una persona, solo o apilado con los de su grupo.',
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

const PERSONAS = ['Ana López', 'Luis Pérez', 'Jimena Ríos', 'Carla Soto', 'Diego Torres', 'Sofía Mora', 'Pablo Gil', 'Elena Cruz']
  .map((nombre, orden) => ({ nombre, orden }));
const NOMBRE_DE_TAMANO: Record<TamanoDeAvatar, string> = { chico: 'Chico, 24 px', mediano: 'Mediano, 42 px', grande: 'Grande, 84 px' };
const TODOS: TamanoDeAvatar[] = ['chico', 'mediano', 'grande'];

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
    origen: 'El círculo es el de las filas de persona (inventario 9.6); los colores, el tamaño chico y el grupo apilado salen de las fichas de la mesa (12.9, D1056 y D1079). El avatar con foto no está: en la app depende de la cuenta.',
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
        <GrupoDeAvatares nombre="3 personas en el grupo" personas={[{ nombre: 'Ana López' }, { nombre: 'Luis Pérez' }, { nombre: 'Jimena Ríos' }]} />
      </Variante>
    </Variantes>
  ),
};
