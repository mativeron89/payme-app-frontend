import type { ReactNode } from 'react';
import { Icon } from '../../src/components/Icon';
import { Boton, type JerarquiaDeBoton, type PropsDeBoton, type TamanoDeBoton, type TonoDeBoton } from '../../src/piezas/Boton';
import { Forzado } from '../apoyo/Forzado';
import type { Estado } from '../apoyo/Rotulo';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Botón',
  parameters: {
    descripcion: 'Botón (Button). La acción de la pantalla: cuatro jerarquías, dos tonos y dos tamaños.',
  },
  argTypes: {
    children: { name: 'texto', control: 'text' },
    jerarquia: { name: 'jerarquía', control: 'inline-radio', options: ['principal', 'secundario', 'contorno', 'terciario'] },
    tono: { control: 'inline-radio', options: ['primario', 'peligro'] },
    tamano: { name: 'tamaño', control: 'inline-radio', options: ['grande', 'chico'] },
    anchoCompleto: { name: 'a todo el ancho', control: 'boolean' },
    ocupado: { control: 'boolean' },
    disabled: { name: 'apagado', control: 'boolean' },
    ladoDelIcono: { name: 'lado del ícono', control: 'inline-radio', options: ['izquierda', 'derecha'] },
    icono: { table: { disable: true } },
  },
};

const JERARQUIAS: [JerarquiaDeBoton, string][] = [
  ['principal', 'Principal'], ['secundario', 'Secundario'], ['contorno', 'Contorno'], ['terciario', 'Terciario'],
];
const TONOS: [TonoDeBoton, string][] = [['primario', 'primario'], ['peligro', 'de peligro']];

// De dónde sale cada combinación. Tres las eligió Mati el 25/12/2026 sobre
// imágenes de la app, y su origen empieza con esa fecha; las demás se arman con
// formatos que la app ya tiene.
const ORIGENES: Record<`${JerarquiaDeBoton} ${TonoDeBoton}`, [Estado, string]> = {
  'principal primario': ['elegido', '25/12/2026 · «Naranja» y «Relieve en todos.»: naranja con letra blanca, esquina de 18 px, labio de 3 px, letra de 15 px en negrita y 51 px de alto.'],
  'principal peligro': ['elegido', '25/12/2026 · «B, con relieve»: rosa con letra roja, a todo el ancho y sin candado.'],
  'secundario primario': ['elegido', '25/12/2026 · «Relieve en todos.»: blanco, letra azul, borde y labio grises.'],
  'secundario peligro': ['propuesto', 'Derivado del secundario elegido con la letra del de peligro; la app no tiene este formato (su «Salir del viaje», inventario 4.4, es blanco con letra azul).'],
  'contorno primario': ['propuesto', 'Inventario 2.2, «Borde azul» (el contorno más usado: 12 veces): sin relleno, con borde y letra del azul de acción. Alto, esquina y letra del elegido; sin relieve, como en la app.'],
  'contorno peligro': ['propuesto', 'Derivado del contorno con el borde y la letra del de peligro; la app no tiene este formato.'],
  'terciario primario': ['propuesto', 'Inventario 3.1 (el botón de texto más usado: 11 veces): sólo la letra, en negrita. Toma el turquesa oscuro que ese botón tiene al pie de Entrar, no el claro de su formato base, que como letra sobre blanco da 2,97 a 1. Alto y letra del elegido.'],
  'terciario peligro': ['propuesto', 'Derivado del terciario con la letra del de peligro; la app no tiene este formato (su «Borrar» sin caja, inventario 4.9, es turquesa).'],
};
const CHICO = 'Tamaño chico: la letra de 13 px del botón compacto de la app (inventario 2.2 y 4.1) y 44 px de alto, su mínimo para tocar.';
const CONTRASTE = 'La letra blanca sobre el naranja da un contraste de 2,96 a 1, por debajo del 4,5 a 1 que se pide para este tamaño de letra. Es un riesgo ya aceptado por Mati: queda a la vista para revisarlo.';

function rotuloDe(jerarquia: JerarquiaDeBoton = 'principal', tono: TonoDeBoton = 'primario', tamano: TamanoDeBoton = 'grande') {
  const [estado, origen] = ORIGENES[`${jerarquia} ${tono}`];
  return tamano === 'chico' ? { estado: 'propuesto' as const, origen: CHICO } : { estado, origen };
}
const nombreDe = (jerarquia: JerarquiaDeBoton, tono: TonoDeBoton) =>
  JERARQUIAS.find(([j]) => j === jerarquia)![1] + ' ' + TONOS.find(([t]) => t === tono)![1];

// Una variante para probar con los controles: el rótulo acompaña lo que se ve.
const Probador = (args: PropsDeBoton) => {
  const { jerarquia = 'principal', tono = 'primario', tamano = 'grande' } = args;
  return (
    <div style={{ maxWidth: 390 }}>
      <Variante nombre={nombreDe(jerarquia, tono) + (tamano === 'chico' ? ', chico' : '')} {...rotuloDe(jerarquia, tono, tamano)}>
        <Boton {...args} />
      </Variante>
    </div>
  );
};
const mas = <Icon name="plus" size={18} />;
const flecha = <Icon name="chevron-right" size={18} />;

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Arriba, el tono primario; abajo, el de peligro. Tres combinaciones están elegidas y cinco son propuestas: cada una lleva su rótulo.',
  },
  render: () => (
    <Variantes columna={230}>
      {TONOS.flatMap(([tono]) => JERARQUIAS.map(([jerarquia]) => (
        <Variante
          key={jerarquia + tono}
          nombre={nombreDe(jerarquia, tono)}
          {...rotuloDe(jerarquia, tono)}
          nota={jerarquia === 'principal' && tono === 'primario' ? CONTRASTE : undefined}
        >
          <Boton jerarquia={jerarquia} tono={tono} anchoCompleto={jerarquia !== 'terciario'}>
            {tono === 'peligro' ? 'Cerrar viaje' : 'Finalizar'}
          </Boton>
        </Variante>
      )))}
    </Variantes>
  ),
};

export const Principal = {
  name: 'Principal',
  tags: ['controles'],
  parameters: { estado: 'elegido', origen: ORIGENES['principal primario'][1], nota: CONTRASTE },
  args: { children: 'Finalizar', jerarquia: 'principal', tono: 'primario', tamano: 'grande', anchoCompleto: true, ocupado: false, disabled: false },
  render: Probador,
};

export const Secundario = {
  name: 'Secundario',
  tags: ['controles'],
  parameters: { estado: 'elegido', origen: ORIGENES['secundario primario'][1] },
  args: { ...Principal.args, children: 'Revisar tickets', jerarquia: 'secundario' },
  render: Probador,
};

export const Contorno = {
  name: 'Contorno',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ORIGENES['contorno primario'][1] },
  args: { ...Principal.args, children: 'Invitar', jerarquia: 'contorno' },
  render: Probador,
};

export const Terciario = {
  name: 'Terciario',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ORIGENES['terciario primario'][1] },
  args: { ...Principal.args, children: 'Crea tu cuenta', jerarquia: 'terciario', anchoCompleto: false },
  render: Probador,
};

export const DePeligro = {
  name: 'De peligro',
  parameters: {
    estado: 'elegido',
    origen: ORIGENES['principal peligro'][1] + ' Las otras tres jerarquías de peligro son propuestas.',
  },
  render: () => (
    <Variantes columna={230}>
      {JERARQUIAS.map(([jerarquia]) => (
        <Variante key={jerarquia} nombre={nombreDe(jerarquia, 'peligro')} {...rotuloDe(jerarquia, 'peligro')}>
          <Boton jerarquia={jerarquia} tono="peligro" anchoCompleto={jerarquia !== 'terciario'}>
            {jerarquia === 'principal' ? 'Cerrar viaje' : jerarquia === 'secundario' ? 'Salir del viaje' : jerarquia === 'contorno' ? 'Eliminar' : 'Borrar'}
          </Boton>
        </Variante>
      ))}
    </Variantes>
  ),
};

export const Tamanos = {
  name: 'Tamaños',
  parameters: {
    estado: 'propuesto',
    origen: 'La app tiene hoy dos tamaños de botón. El grande es el de las medidas elegidas el 25/12; el chico es una propuesta.',
  },
  render: () => (
    <Variantes columna={230}>
      {(['grande', 'chico'] as const).flatMap(tamano => JERARQUIAS.map(([jerarquia]) => (
        <Variante
          key={jerarquia + tamano}
          nombre={nombreDe(jerarquia, 'primario') + ', ' + tamano}
          {...rotuloDe(jerarquia, 'primario', tamano)}
        >
          <Boton jerarquia={jerarquia} tamano={tamano}>{tamano === 'chico' ? 'Invitar' : 'Finalizar'}</Boton>
        </Variante>
      )))}
    </Variantes>
  ),
};

export const ConIcono = {
  name: 'Con ícono',
  parameters: {
    estado: 'propuesto',
    origen: 'La app ya acompaña el texto de algunos botones con un ícono de 18 px: antes del texto (inventario 3.11, «Con lápiz») o después (inventario 3.10, «Con flecha»).',
  },
  render: () => {
    const origenAntes = 'Ícono antes del texto, como «Modificar ítems» (inventario 3.11).';
    const origenDespues = 'Ícono después del texto, como «Ver todo» (inventario 3.10).';
    return (
      <Variantes>
        <Variante nombre="Principal, ícono a la izquierda" estado="propuesto" origen={origenAntes}>
          <Boton icono={mas} anchoCompleto>Agregar gasto</Boton>
        </Variante>
        <Variante nombre="Secundario, ícono a la izquierda" estado="propuesto" origen={origenAntes}>
          <Boton jerarquia="secundario" icono={mas} anchoCompleto>Agregar gasto</Boton>
        </Variante>
        <Variante nombre="Contorno, ícono a la derecha" estado="propuesto" origen={origenDespues}>
          <Boton jerarquia="contorno" icono={flecha} ladoDelIcono="derecha" anchoCompleto>Continuar</Boton>
        </Variante>
        <Variante nombre="Terciario, ícono a la derecha" estado="propuesto" origen={origenDespues}>
          <Boton jerarquia="terciario" icono={flecha} ladoDelIcono="derecha">Ver todo</Boton>
        </Variante>
        <Variante nombre="Chico, ícono a la izquierda" estado="propuesto" origen={origenAntes + ' ' + CHICO}>
          <Boton jerarquia="contorno" tamano="chico" icono={<Icon name="plus" size={16} />}>Invitar</Boton>
        </Variante>
      </Variantes>
    );
  },
};

export const Estados = {
  name: 'Estados',
  parameters: {
    estado: 'propuesto',
    origen: 'Mati todavía no eligió ningún estado. Cada uno sale de cómo se comportan hoy los botones de la app.',
  },
  render: () => {
    const filas: [string, string, (jerarquia: JerarquiaDeBoton) => ReactNode][] = [
      ['En reposo', 'El botón tal como se ve al llegar a la pantalla.', j => <Boton jerarquia={j} anchoCompleto={j !== 'terciario'}>Finalizar</Boton>],
      ['Presionado', 'Baja 2 px (con relieve, sobre su labio), como «Cerrar viaje» y «Salir del viaje» (inventario 4.3 y 4.4, D1168).', j => (
        <Forzado estado="presionado"><Boton jerarquia={j} anchoCompleto={j !== 'terciario'}>Finalizar</Boton></Forzado>
      )],
      ['Con el foco del teclado', 'El anillo azul de 2 px de los botones de la app, 4 px hacia afuera para no pisar el labio.', j => (
        <Forzado estado="foco"><Boton jerarquia={j} anchoCompleto={j !== 'terciario'}>Finalizar</Boton></Forzado>
      )],
      ['Apagado', 'Como los botones de hoy: 60 % de opacidad y no admite toques.', j => <Boton jerarquia={j} anchoCompleto={j !== 'terciario'} disabled>Finalizar</Boton>],
      ['Ocupado', 'Un giro junto al texto y sin admitir otro toque, como «Unirme con código» mientras envía.', j => (
        <Boton jerarquia={j} anchoCompleto={j !== 'terciario'} ocupado>Guardando</Boton>
      )],
    ];
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <Variantes columna={420}>
          {filas.map(([nombre, origen, dibujar]) => (
            <Variante key={nombre} nombre={nombre} estado="propuesto" origen={origen}>
              {JERARQUIAS.map(([jerarquia]) => (
                <div key={jerarquia} style={{ flex: '1 1 150px', display: 'flex', justifyContent: 'center' }}>{dibujar(jerarquia)}</div>
              ))}
            </Variante>
          ))}
          <Variante nombre="Texto largo en un teléfono angosto" estado="propuesto" origen="El texto pasa a dos renglones y el botón crece; no se corta." ancho={240}>
            <Boton anchoCompleto>Finalizar y avisar a todo el grupo</Boton>
          </Variante>
        </Variantes>
      </div>
    );
  },
};
