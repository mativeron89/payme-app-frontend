import { useState } from 'react';
import { Campo, CampoArea, CampoDeCodigo, CampoSelector } from '../../src/piezas/Campo';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Campo',
  parameters: {
    descripcion: 'Campo (Input). Para escribir o elegir un dato: texto, contraseña, usuario con «@», importe, código, búsqueda, fecha, hora, lista desplegable o varios renglones.',
  },
  argTypes: {
    etiqueta: { control: 'text' },
    placeholder: { name: 'texto de ejemplo', control: 'text' },
    ayuda: { control: 'text' },
    error: { control: 'text' },
    disabled: { name: 'deshabilitado', control: 'boolean' },
  },
};

const TEXTO = 'Inventario 10.1, el campo de Entrar y Crea tu cuenta (el más usado: 24 veces): 48 px de alto, esquina de 12, borde gris fuerte de 1 px y la etiqueta arriba, en negrita.';
const OTRO = 'El otro campo de formulario de la app (inventario 10.2, 23 veces) lleva borde de 1,5 px y esquina de 10; hay tres más con borde pálido (10.3 a 10.5).';
const AYUDA = 'El renglón gris debajo del campo sale del campo de usuario con «@» (inventario 10.9).';
const ERROR = 'Inventario 10.1 y 13.6: borde de 2 px marrón y el mensaje debajo, en el mismo color. El código de mesa y el monto de la propina marcan hoy su error en rojo (10.10 y 10.11): aquí toda la familia usa el marrón del 10.1.';
const DESHABILITADO = 'El 60 % de opacidad de los campos deshabilitados de la app (inventario 10.2).';
const FOCO = 'Inventario 10.1: borde turquesa oscuro y un halo suave de 3 px.';
const IMPORTE = 'Inventario 10.11, «Monto en pesos» de la propina (D905): el signo de pesos fuera de la caja y teclado de números. El número lleva la letra de los importes, como el monto de un gasto del viaje (10.4). Lo escrito se pasa a centavos enteros fuera de la pieza.';
const CODIGO = 'Inventario 10.10, «Unirme con código»: un solo campo dibujado en casilleros de 44 × 54 px, con el prefijo fijo delante. Se puede pegar el código entero. El código de mesa de la app tiene «PA-» y 5 números.';
const CODIGO_DE_6 = 'Derivado del 10.10: la cantidad de casilleros se puede cambiar. La app no tiene hoy un código de 6.';
const BUSCADOR = 'Inventario 10.6, el buscador de Amigos (D195, el más usado: 11 veces): sin caja, con lupa y una línea debajo. Viajes tiene otro con borde pálido (10.7).';
const BUSCADOR_CON_BORDE = 'Inventario 10.7, el buscador de miembros de Crear viaje (sin decisión encontrada): caja de 50 px con borde pálido de 1,5 px y esquina de 10, la lupa adentro y, con foco, borde turquesa doble.';
const SOLO_LECTURA = 'Derivado de la caja del 10.1 con fondo gris muy pálido y borde pálido: se lee y se copia, no se escribe. No se apaga para que siga siendo legible. La app no tiene un campo de sólo lectura.';
const SIN_OJO = 'Inventario 10.1: la contraseña de Entrar es el campo de texto con puntos en lugar de letras.';
const OJO = 'Derivado de la caja del 10.1: un botón con el ojo adentro, a la derecha, con 44 px para el dedo. La app no tiene hoy un botón para ver la contraseña.';
const ARROBA = 'Inventario 10.9, el campo de usuario con «@» (sin decisión encontrada): la «@» fija delante, en gris y seminegrita, sin mayúsculas ni corrector. Lleva la caja del 10.1 (48 px, borde de 1 px, esquina de 12); en la app hoy mide 44 px, con borde de 1,5 px y esquina de 10.';
const FECHA_Y_HORA = 'Los campos de fecha y de hora del teléfono, como en «Editar actividad» del itinerario (inventario 10.2), con la caja del 10.1.';
const SELECTOR = 'La lista desplegable del teléfono, como «Aparece en Inicio» de la configuración del viaje (D1116), con la caja del 10.1. La flecha es la del teléfono.';
const AREA = 'El campo de varios renglones de «Editar actividad» (inventario 10.2) con la caja del 10.1. La nota de Viajes (10.12, D290) es otro formato: borde turquesa, esquina de 16 y 200 px de alto.';

const lleno = { flex: '1 1 100%', minWidth: 0 } as const;
const DIAS = [7, 15, 30, 60].map((dias) => ({ valor: String(dias), etiqueta: dias + ' días antes' }));
const AYUDA_DE_USUARIO = 'De 3 a 20 caracteres: minúsculas, números, punto y guion bajo.';
const VER = { mostrar: 'Mostrar la contraseña', ocultar: 'Ocultar la contraseña' };
const SIN_MESA = 'No encontramos una mesa abierta con ese código. Revísalo.';

// El código recuerda lo escrito para poder probarlo.
const CodigoDeMesa = ({ inicial = '', celdas, sinPrefijo = false, error, apagado }: {
  inicial?: string; celdas?: number; sinPrefijo?: boolean; error?: string; apagado?: boolean;
}) => {
  const [valor, setValor] = useState(inicial);
  return (
    <CampoDeCodigo
      etiqueta="Escribe el código de la mesa"
      prefijo={sinPrefijo ? undefined : 'PA-'}
      celdas={celdas}
      valor={valor}
      alCambiar={setValor}
      error={error}
      apagado={apagado}
    />
  );
};

type Args = { etiqueta: string; placeholder: string; ayuda: string; error: string; disabled: boolean };
const Probador = ({ etiqueta, placeholder, ayuda, error, disabled }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante
      nombre={error ? 'Con error' : disabled ? 'Deshabilitado' : ayuda ? 'Con ayuda' : 'Texto con etiqueta'}
      estado="propuesto"
      origen={error ? ERROR : disabled ? DESHABILITADO : ayuda ? AYUDA : TEXTO}
      fondo="var(--surface)"
    >
      <div style={lleno}>
        <Campo etiqueta={etiqueta} placeholder={placeholder || undefined} ayuda={ayuda || undefined} error={error || undefined} disabled={disabled} />
      </div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'La caja es una sola, la del campo de Entrar y Crea tu cuenta (inventario 10.1). ' + OTRO + ' El importe, el código y el buscador conservan su forma de hoy.',
  },
  render: () => (
    <Variantes columna={340}>
      <Variante nombre="Texto con etiqueta" estado="propuesto" origen={TEXTO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" placeholder="Ej.: Cancún con amigos" /></div>
      </Variante>
      <Variante nombre="Con ayuda" estado="propuesto" origen={AYUDA} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Tu usuario" defaultValue="ana.lopez" ayuda="De 3 a 20 caracteres: minúsculas, números, punto y guion bajo." /></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Tu usuario" defaultValue="ana" error="Ese usuario ya está en uso. Prueba con otro." /></div>
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" defaultValue="Cancún con amigos" disabled /></div>
      </Variante>
      <Variante nombre="Sólo lectura" estado="propuesto" origen={SOLO_LECTURA} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Código del viaje" defaultValue="CANCUN-48213" readOnly /></div>
      </Variante>
      <Variante nombre="Contraseña con ojo" estado="propuesto" origen={OJO} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia-verde-27" ojo={VER} /></div>
      </Variante>
      <Variante nombre="Con «@»" estado="propuesto" origen={ARROBA} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="arroba" etiqueta="Tu usuario" defaultValue="ana.lopez" ayuda={AYUDA_DE_USUARIO} /></div>
      </Variante>
      <Variante nombre="Importe" estado="propuesto" origen={IMPORTE} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="importe" etiqueta="Monto en pesos" placeholder="0.00" defaultValue="120.50" /></div>
      </Variante>
      <Variante nombre="Código" estado="propuesto" origen={CODIGO} fondo="var(--surface)">
        <div style={lleno}><CodigoDeMesa inicial="48" /></div>
      </Variante>
      <Variante nombre="Buscador" estado="propuesto" origen={BUSCADOR} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="buscador" etiqueta="Buscar entre tus amigos" placeholder="Buscar entre tus amigos" /></div>
      </Variante>
      <Variante nombre="Buscador con borde" estado="propuesto" origen={BUSCADOR_CON_BORDE} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="buscador" conBorde etiqueta="Busca en Amigos o escribe su usuario" placeholder="Nombre o usuario" /></div>
      </Variante>
      <Variante nombre="Fecha y hora" estado="propuesto" origen={FECHA_Y_HORA} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="fecha" etiqueta="Fecha" defaultValue="2026-10-08" /></div>
        <div style={lleno}><Campo tipo="hora" etiqueta="Hora" defaultValue="13:30" /></div>
      </Variante>
      <Variante nombre="Selector desplegable" estado="propuesto" origen={SELECTOR} fondo="var(--surface)">
        <div style={lleno}><CampoSelector etiqueta="Aparece en Inicio" defaultValue="30" opciones={DIAS} /></div>
      </Variante>
      <Variante nombre="Área de texto" estado="propuesto" origen={AREA} fondo="var(--surface)">
        <div style={lleno}><CampoArea etiqueta="Notas" maxLength={500} defaultValue="Llevar efectivo para la lancha y salir antes de las 9." /></div>
      </Variante>
    </Variantes>
  ),
};

export const Texto = {
  name: 'Texto',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TEXTO + ' ' + OTRO },
  args: { etiqueta: 'Nombre del viaje', placeholder: 'Ej.: Cancún con amigos', ayuda: '', error: '', disabled: false },
  render: Probador,
};

export const Importe = {
  name: 'Importe',
  parameters: { estado: 'propuesto', origen: IMPORTE },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Vacío" estado="propuesto" origen={IMPORTE} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="importe" etiqueta="Monto en pesos" placeholder="0.00" /></div>
      </Variante>
      <Variante nombre="Lleno" estado="propuesto" origen={IMPORTE} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="importe" etiqueta="Monto en pesos" placeholder="0.00" defaultValue="120.50" /></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="importe" etiqueta="Monto en pesos" placeholder="0.00" defaultValue="0" error="Escribe un monto mayor que cero." /></div>
      </Variante>
    </Variantes>
  ),
};

export const Codigo = {
  name: 'Código',
  parameters: { estado: 'propuesto', origen: CODIGO },
  render: () => (
    <Variantes columna={360}>
      <Variante nombre="Vacío" estado="propuesto" origen={CODIGO} fondo="var(--surface)">
        <div style={lleno}><CodigoDeMesa /></div>
      </Variante>
      <Variante nombre="A medio escribir, con foco" estado="propuesto" origen={CODIGO + ' Con foco se marca en azul el casillero que toca llenar.'} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><CodigoDeMesa inicial="48" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Lleno" estado="propuesto" origen={CODIGO} fondo="var(--surface)">
        <div style={lleno}><CodigoDeMesa inicial="48213" /></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><CodigoDeMesa inicial="48213" error={SIN_MESA} /></div>
      </Variante>
      <Variante nombre="Deshabilitado" estado="propuesto" origen="Inventario 10.10: mientras se envía, los casilleros quedan en gris pálido." fondo="var(--surface)">
        <div style={lleno}><CodigoDeMesa inicial="48213" apagado /></div>
      </Variante>
      <Variante nombre="De 6 casilleros, sin prefijo" estado="propuesto" origen={CODIGO_DE_6} fondo="var(--surface)">
        <div style={lleno}><CodigoDeMesa inicial="482" celdas={6} sinPrefijo /></div>
      </Variante>
    </Variantes>
  ),
};

export const Buscador = {
  name: 'Buscador',
  parameters: { estado: 'propuesto', origen: BUSCADOR },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Vacío" estado="propuesto" origen={BUSCADOR} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="buscador" etiqueta="Buscar entre tus amigos" placeholder="Buscar entre tus amigos" /></div>
      </Variante>
      <Variante nombre="Lleno" estado="propuesto" origen={BUSCADOR} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="buscador" etiqueta="Buscar entre tus amigos" placeholder="Buscar entre tus amigos" defaultValue="Luis" /></div>
      </Variante>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen="Inventario 10.6: el anillo azul de 2 px de los controles de la app." fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Campo tipo="buscador" etiqueta="Buscar entre tus amigos" placeholder="Buscar entre tus amigos" /></div>
        </Forzado>
      </Variante>
    </Variantes>
  ),
};

export const BuscadorConBorde = {
  name: 'Buscador con borde',
  parameters: { estado: 'propuesto', origen: BUSCADOR_CON_BORDE },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Vacío" estado="propuesto" origen={BUSCADOR_CON_BORDE} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="buscador" conBorde etiqueta="Busca en Amigos o escribe su usuario" placeholder="Nombre o usuario" /></div>
      </Variante>
      <Variante nombre="Lleno" estado="propuesto" origen={BUSCADOR_CON_BORDE} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="buscador" conBorde etiqueta="Busca en Amigos o escribe su usuario" placeholder="Nombre o usuario" defaultValue="Luis" /></div>
      </Variante>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen={BUSCADOR_CON_BORDE} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Campo tipo="buscador" conBorde etiqueta="Busca en Amigos o escribe su usuario" placeholder="Nombre o usuario" /></div>
        </Forzado>
      </Variante>
    </Variantes>
  ),
};

export const FechaYHora = {
  name: 'Fecha y hora',
  parameters: { estado: 'propuesto', origen: FECHA_Y_HORA },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Fecha" estado="propuesto" origen={FECHA_Y_HORA} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="fecha" etiqueta="Fecha" defaultValue="2026-10-08" /></div>
      </Variante>
      <Variante nombre="Hora" estado="propuesto" origen={FECHA_Y_HORA} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="hora" etiqueta="Hora" defaultValue="13:30" /></div>
      </Variante>
      <Variante nombre="Fecha sin elegir, con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="fecha" etiqueta="Al" error="La fecha «Al» no puede ser antes de «Del»." defaultValue="2026-10-02" /></div>
      </Variante>
    </Variantes>
  ),
};

export const Selector = {
  name: 'Selector desplegable',
  parameters: { estado: 'propuesto', origen: SELECTOR },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Con una opción elegida" estado="propuesto" origen={SELECTOR} fondo="var(--surface)">
        <div style={lleno}><CampoSelector etiqueta="Aparece en Inicio" defaultValue="30" opciones={DIAS} /></div>
      </Variante>
      <Variante nombre="Con ayuda" estado="propuesto" origen={AYUDA} fondo="var(--surface)">
        <div style={lleno}>
          <CampoSelector etiqueta="Aparece en Inicio" defaultValue="7" opciones={DIAS} ayuda="Sólo cambia lo que ves en tu Inicio." />
        </div>
      </Variante>
      <Variante nombre="Deshabilitado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><CampoSelector etiqueta="Aparece en Inicio" defaultValue="30" opciones={DIAS} disabled /></div>
      </Variante>
    </Variantes>
  ),
};

export const AreaDeTexto = {
  name: 'Área de texto',
  parameters: { estado: 'propuesto', origen: AREA },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Vacía" estado="propuesto" origen={AREA} fondo="var(--surface)">
        <div style={lleno}><CampoArea etiqueta="Notas" maxLength={500} placeholder="Algo que el grupo tenga que saber" /></div>
      </Variante>
      <Variante nombre="Llena" estado="propuesto" origen={AREA} fondo="var(--surface)">
        <div style={lleno}><CampoArea etiqueta="Notas" maxLength={500} defaultValue="Llevar efectivo para la lancha y salir antes de las 9." /></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><CampoArea etiqueta="Notas" maxLength={500} defaultValue="Llevar efectivo" error="No pudimos guardar la nota. Intenta de nuevo." /></div>
      </Variante>
    </Variantes>
  ),
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Los cinco estados del campo de texto. Valen igual para el importe, la fecha, la hora, el selector y el área de texto.' },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Vacío" estado="propuesto" origen={TEXTO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" placeholder="Ej.: Cancún con amigos" /></div>
      </Variante>
      <Variante nombre="Con foco" estado="propuesto" origen={FOCO} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Campo etiqueta="Nombre del viaje" placeholder="Ej.: Cancún con amigos" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Lleno" estado="propuesto" origen={TEXTO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" defaultValue="Cancún con amigos" /></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" defaultValue="" error="Ponle un nombre al viaje." /></div>
      </Variante>
      <Variante nombre="Deshabilitado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" defaultValue="Cancún con amigos" disabled /></div>
      </Variante>
    </Variantes>
  ),
};

export const ApagadoYSoloLectura = {
  name: 'Apagado y sólo lectura',
  parameters: { estado: 'propuesto', origen: DESHABILITADO + ' ' + SOLO_LECTURA },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Apagado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" defaultValue="Cancún con amigos" disabled /></div>
      </Variante>
      <Variante nombre="Apagado y vacío" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" placeholder="Ej.: Cancún con amigos" disabled /></div>
      </Variante>
      <Variante nombre="Sólo lectura" estado="propuesto" origen={SOLO_LECTURA} fondo="var(--surface)" nota="El texto se puede seleccionar y copiar, y recibe el foco del teclado.">
        <div style={lleno}><Campo etiqueta="Código del viaje" defaultValue="CANCUN-48213" readOnly /></div>
      </Variante>
      <Variante nombre="Sólo lectura, con ayuda" estado="propuesto" origen={SOLO_LECTURA} fondo="var(--surface)">
        <div style={lleno}><Campo etiqueta="Nombre del viaje" defaultValue="Cancún con amigos" readOnly ayuda="Sólo quien creó el viaje puede cambiarlo." /></div>
      </Variante>
      <Variante nombre="Sólo lectura, con foco" estado="propuesto" origen={SOLO_LECTURA + ' Con foco conserva el borde turquesa del 10.1.'} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Campo etiqueta="Código del viaje" defaultValue="CANCUN-48213" readOnly /></div>
        </Forzado>
      </Variante>
    </Variantes>
  ),
};

export const Contrasena = {
  name: 'Contraseña con ojo',
  parameters: { estado: 'propuesto', origen: OJO },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Sin ojo" estado="propuesto" origen={SIN_OJO} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia-verde-27" /></div>
      </Variante>
      <Variante nombre="Con ojo, oculta" estado="propuesto" origen={OJO} fondo="var(--surface)" nota="Toca el ojo para ver lo escrito.">
        <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia-verde-27" ojo={VER} /></div>
      </Variante>
      <Variante nombre="Con ojo, a la vista" estado="propuesto" origen={OJO} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia-verde-27" ojo={{ ...VER, aLaVista: true }} /></div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia" ojo={VER} error="Usa al menos 8 caracteres." /></div>
      </Variante>
      <Variante nombre="Con foco: el campo y el ojo" estado="propuesto" origen={FOCO + ' El ojo, cuando el foco pasa a él, lleva el anillo azul de 2 px de los controles de la app, por dentro del botón. Se muestran los dos a la vez.'} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia-verde-27" ojo={VER} /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="contrasena" etiqueta="Contraseña" defaultValue="sandia-verde-27" ojo={VER} disabled /></div>
      </Variante>
    </Variantes>
  ),
};

export const ConArroba = {
  name: 'Con «@»',
  parameters: { estado: 'propuesto', origen: ARROBA },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Vacío" estado="propuesto" origen={ARROBA} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="arroba" etiqueta="Tu usuario" placeholder="usuario" ayuda={AYUDA_DE_USUARIO} /></div>
      </Variante>
      <Variante nombre="Lleno" estado="propuesto" origen={ARROBA} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="arroba" etiqueta="Tu usuario" defaultValue="ana.lopez" ayuda={AYUDA_DE_USUARIO} /></div>
      </Variante>
      <Variante nombre="Con foco" estado="propuesto" origen={FOCO} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Campo tipo="arroba" etiqueta="Tu usuario" defaultValue="ana.lopez" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={ERROR + ' En la app el borde del campo con «@» ya es marrón cuando hay un error.'} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="arroba" etiqueta="Tu usuario" defaultValue="ana" error="Ese usuario ya está en uso. Prueba con otro." /></div>
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Campo tipo="arroba" etiqueta="Tu usuario" defaultValue="ana.lopez" disabled /></div>
      </Variante>
    </Variantes>
  ),
};
