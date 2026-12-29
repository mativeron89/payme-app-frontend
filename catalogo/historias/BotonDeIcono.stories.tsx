import { Icon } from '../../src/components/Icon';
import { BotonDeIcono, type PropsDeBotonDeIcono, type TonoDeBotonDeIcono } from '../../src/piezas/BotonDeIcono';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

const cruz = <Icon name="x" size={20} />;
const tacho = <Icon name="trash" size={18} />;
const flecha = <Icon name="chevron-left" size={20} />;
const casita = <Icon name="home" size={20} />;

export default {
  title: 'Componentes/Botón de ícono',
  parameters: {
    descripcion: 'Botón de ícono (Icon button). Un dibujo sin texto que se toca: cerrar, borrar, volver. Mide 44 por 44 y lleva un nombre para el lector de pantalla.',
  },
  argTypes: {
    nombre: { name: 'nombre para el lector de pantalla', control: 'text' },
    tono: { control: 'inline-radio', options: ['neutro', 'tenue', 'peligro', 'sobreOscuro'] },
    icono: {
      name: 'ícono', control: 'inline-radio', options: ['cruz', 'tacho', 'flecha', 'casita'],
      mapping: { cruz, tacho, flecha, casita },
    },
    disabled: { name: 'apagado', control: 'boolean' },
  },
};

const OSCURO = 'var(--navy)';
// Los estados se miran sobre el blanco de una tarjeta: el presionado es el gris del fondo de la pantalla.
const CLARO = 'var(--surface)';
const CAJA = 'La caja de 44 por 44, redonda y sin fondo, es la del tacho de Avisos (inventario 4.10, D178).';
// De dónde sale cada tono: un botón de ícono que la app ya tiene.
const TONOS: Record<TonoDeBotonDeIcono, { nombre: string; origen: string }> = {
  neutro: { nombre: 'Neutro', origen: 'Inventario 18 («cinco cruces y un tacho»): la cruz que cierra la guía, del color del texto. ' + CAJA },
  tenue: { nombre: 'Tenue', origen: 'Inventario 4.10, «Tacho gris» (10 veces, D178): el dibujo en el gris de los textos secundarios, sin fondo ni borde.' },
  peligro: { nombre: 'De peligro', origen: 'Inventario 18: la cruz que quita la tarjeta del tutorial de Inicio, del color de peligro. ' + CAJA },
  sobreOscuro: { nombre: 'Sobre fondo oscuro', origen: 'Inventario 5.3, «Flecha y logo» (D1094 y D1166): la flecha blanca de volver del encabezado azul.' },
};
const ORDEN = Object.keys(TONOS) as TonoDeBotonDeIcono[];
const fondoDe = (tono: TonoDeBotonDeIcono) => (tono === 'sobreOscuro' ? OSCURO : undefined);

// Una variante para probar con los controles: el rótulo acompaña lo que se ve.
const Probador = (args: PropsDeBotonDeIcono) => {
  const tono = args.tono ?? 'neutro';
  return (
    <div style={{ maxWidth: 390 }}>
      <Variante nombre={TONOS[tono].nombre} estado="propuesto" origen={TONOS[tono].origen} fondo={fondoDe(tono)}>
        <BotonDeIcono {...args} />
      </Variante>
    </div>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Cuatro tonos, armados con los botones de ícono que la app ya tiene: cada uno dice de cuál sale. Mati todavía no decidió ninguno.',
  },
  render: () => (
    <Variantes columna={230}>
      {ORDEN.map(tono => (
        <Variante key={tono} nombre={TONOS[tono].nombre} estado="propuesto" origen={TONOS[tono].origen} fondo={fondoDe(tono)}>
          <BotonDeIcono nombre={tono === 'sobreOscuro' ? 'Volver' : 'Cerrar'} icono={tono === 'sobreOscuro' ? flecha : cruz} tono={tono} />
        </Variante>
      ))}
    </Variantes>
  ),
};

export const Neutro = {
  name: 'Neutro',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TONOS.neutro.origen },
  args: { nombre: 'Cerrar', icono: 'cruz', tono: 'neutro', disabled: false },
  render: Probador,
};

export const Tenue = {
  name: 'Tenue',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TONOS.tenue.origen },
  args: { ...Neutro.args, nombre: 'Borrar el aviso', icono: 'tacho', tono: 'tenue' },
  render: Probador,
};

export const DePeligro = {
  name: 'De peligro',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TONOS.peligro.origen },
  args: { ...Neutro.args, nombre: 'Quitar', tono: 'peligro' },
  render: Probador,
};

export const SobreFondoOscuro = {
  name: 'Sobre fondo oscuro',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TONOS.sobreOscuro.origen },
  args: { ...Neutro.args, nombre: 'Volver', icono: 'flecha', tono: 'sobreOscuro' },
  render: Probador,
};

export const ParaQueSeUsa = {
  name: 'Para qué se usa',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 18 y 5: los cuatro usos que la app ya tiene para un dibujo que se toca. Los dibujos son del juego de íconos de la app.',
  },
  render: () => (
    <Variantes columna={230}>
      <Variante nombre="Cerrar" estado="propuesto" origen="Inventario 18: la app tiene cinco cruces distintas para cerrar o quitar. Aquí, una sola, de 20 px.">
        <BotonDeIcono nombre="Cerrar" icono={cruz} />
      </Variante>
      <Variante nombre="Borrar" estado="propuesto" origen="Inventario 4.10, «Tacho gris» (D178): el tacho de 18 px que borra un aviso.">
        <BotonDeIcono nombre="Borrar el aviso" icono={tacho} tono="tenue" />
      </Variante>
      <Variante nombre="Volver" estado="propuesto" origen="Inventario 5.3 (D1094 y D1166): la flecha del encabezado. La app tiene cuatro formas de volver." fondo={OSCURO}>
        <BotonDeIcono nombre="Volver" icono={flecha} tono="sobreOscuro" />
      </Variante>
      <Variante nombre="Ir a Inicio" estado="propuesto" origen="Inventario 5.5, «Casita» (D1103): la casita sola del encabezado de los pasos." fondo={OSCURO}>
        <BotonDeIcono nombre="Ir a Inicio" icono={casita} tono="sobreOscuro" />
      </Variante>
    </Variantes>
  ),
};

export const Estados = {
  name: 'Estados',
  parameters: {
    estado: 'propuesto',
    origen: 'Derivado de los botones de ícono de la app, que no tienen un juego de estados único: cada estado dice de cuál sale.',
  },
  render: () => {
    const par = (apagado = false) => (
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <BotonDeIcono nombre="Cerrar" icono={cruz} disabled={apagado} />
        <BotonDeIcono nombre="Borrar el aviso" icono={tacho} tono="tenue" disabled={apagado} />
        <BotonDeIcono nombre="Quitar" icono={cruz} tono="peligro" disabled={apagado} />
      </div>
    );
    const oscuro = (apagado = false) => <BotonDeIcono nombre="Volver" icono={flecha} tono="sobreOscuro" disabled={apagado} />;
    return (
      <Variantes columna={230}>
        <Variante nombre="En reposo" estado="propuesto" origen="Sólo el dibujo, tal como se ve al llegar a la pantalla." fondo={CLARO}>{par()}</Variante>
        <Variante nombre="Presionado" estado="propuesto" origen="El gris del fondo de la pantalla detrás del dibujo, como «Quitar» al crear un viaje." fondo={CLARO}>
          <Forzado estado="presionado">{par()}</Forzado>
        </Variante>
        <Variante nombre="Con el foco del teclado" estado="propuesto" origen="El anillo azul de 2 px por dentro, como el tacho de Avisos (inventario 4.10)." fondo={CLARO}>
          <Forzado estado="foco">{par()}</Forzado>
        </Variante>
        <Variante nombre="Apagado" estado="propuesto" origen="A la mitad de opacidad y sin admitir toques, como el tacho de Avisos mientras borra." fondo={CLARO}>{par(true)}</Variante>
        <Variante nombre="En reposo, sobre fondo oscuro" estado="propuesto" origen={TONOS.sobreOscuro.origen} fondo={OSCURO}>{oscuro()}</Variante>
        <Variante nombre="Presionado, sobre fondo oscuro" estado="propuesto" origen="Un blanco al 14 % detrás del dibujo: el gris claro de los otros tonos lo taparía." fondo={OSCURO}>
          <Forzado estado="presionado">{oscuro()}</Forzado>
        </Variante>
        <Variante nombre="Con el foco, sobre fondo oscuro" estado="propuesto" origen="El anillo turquesa de los botones del encabezado: el azul no se vería." fondo={OSCURO}>
          <Forzado estado="foco">{oscuro()}</Forzado>
        </Variante>
        <Variante nombre="Apagado, sobre fondo oscuro" estado="propuesto" origen="A la mitad de opacidad, igual que en los otros tonos." fondo={OSCURO}>{oscuro(true)}</Variante>
      </Variantes>
    );
  },
};
