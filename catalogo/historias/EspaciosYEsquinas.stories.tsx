import { Grupo, Valor, leer } from '../apoyo/Valores';

export default {
  title: 'Fundamentos/Espacios y esquinas',
  parameters: {
    descripcion: 'Los espacios, las esquinas y las sombras de la app, con su variable en los estilos y dónde se ven.',
  },
};

const sinPx = (variable: string) => leer(variable).replace('px', '');
const barra = (ancho: number | string) => <span aria-hidden="true" style={{ width: ancho, height: 20, background: 'var(--navy)' }} />;
const esquina = (radio: number | string) => (
  <span aria-hidden="true" style={{ width: 72, height: 56, borderRadius: radio, background: '#fff', border: '2px solid var(--navy)' }} />
);

const ESPACIOS = ['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-6', '--sp-8', '--sp-12'];
// Las esquinas con variable, con las veces que aparece cada medida según el inventario.
const ESQUINAS: [string, string[], string][] = [
  ['Chica', ['--r-sm', '--radius-sm'], 'Configuración · botones. 296 veces.'],
  ['Media', ['--r-md', '--radius'], 'Amigos · Invitar. 144 veces.'],
  ['Grande', ['--r-lg'], 'Tu mesa · tarjetas (D310). Es la más usada: 561 veces.'],
  ['Píldora', ['--r-full'], 'Solicitudes, etiquetas y propina. 540 veces.'],
];
const OTRAS_ESQUINAS: [number, string][] = [
  [12, 'Entrar · campo. 211 veces.'], [14, 'Mesas · el cuadro del título (D285). 178 veces.'],
  [18, 'Inicio · Plan de hoy. Es también la esquina de los botones de Componentes › Botón.'], [20, 'Elige tu usuario.'],
  [24, 'Hojas y barras de abajo.'], [8, 'Mesa · porción.'], [9, 'Configuración · idioma.'], [5, 'Viaje · casilla.'],
];
const SOMBRAS: [string, string[]][] = [
  ['Sombra 1', ['--sh-1']], ['Sombra 2', ['--sh-2', '--shadow-sm']], ['Sombra 3', ['--sh-3']],
  ['Sombra de la tarjeta montada', ['--sh-mounted']], ['Sombra del círculo de escanear', ['--sh-fab']],
];

export const Espacios = {
  name: 'Espacios',
  parameters: {
    estado: 'propuesto',
    origen: 'Variables de la app: siete espacios de base 4 y el mínimo para tocar. Inventario 21: hay 36 medidas a la vista; las más usadas son 12, 8, 16, 2 y 4.',
  },
  render: () => (
    <Grupo>
      {ESPACIOS.map(variable => (
        <Valor key={variable} muestra={barra(`var(${variable})`)} nombre={sinPx(variable) + ' px'} valor="" variables={[variable]} />
      ))}
      <Valor muestra={barra(2)} nombre="2 px" valor="" nota="Es de las medidas más usadas." />
      <Valor muestra={barra('var(--tap-min)')} nombre="Mínimo para tocar" variables={['--tap-min']} donde="Botones, filas e íconos." />
    </Grupo>
  ),
};

export const Esquinas = {
  name: 'Esquinas',
  parameters: {
    estado: 'propuesto',
    origen: 'Variables de la app e inventario 21: cuatro esquinas con variable y 20 medidas a la vista. El sistema de diseño dice 10, 16, 22 y píldora, y sigue pendiente del OK completo de Mati.',
  },
  render: () => (
    <div>
      <Grupo titulo="Con variable: 4">
        {ESQUINAS.map(([nombre, variables, donde]) => (
          <Valor key={nombre} muestra={esquina(`var(${variables[0]})`)} nombre={nombre} variables={variables} donde={donde} />
        ))}
      </Grupo>
      <Grupo titulo="A la vista y sin variable">
        {OTRAS_ESQUINAS.map(([radio, donde]) => (
          <Valor key={radio} muestra={esquina(radio)} nombre={radio + ' px'} valor="" donde={donde} />
        ))}
      </Grupo>
    </div>
  ),
};

export const Sombras = {
  name: 'Sombras',
  parameters: {
    estado: 'propuesto',
    origen: 'Variables de la app e inventario 21: seis variables de sombra (dos valen lo mismo) y 22 sombras distintas a la vista. El sistema de diseño dice tres, y sigue pendiente del OK completo de Mati.',
    nota: 'El relieve de los botones no tiene variable: está en Componentes › Botón.',
  },
  render: () => (
    <Grupo>
      {SOMBRAS.map(([nombre, variables]) => (
        <Valor
          key={nombre}
          ancho={120}
          muestra={<span aria-hidden="true" style={{ width: 88, height: 56, borderRadius: 16, background: '#fff', boxShadow: `var(${variables[0]})` }} />}
          nombre={nombre}
          variables={variables}
        />
      ))}
    </Grupo>
  ),
};
