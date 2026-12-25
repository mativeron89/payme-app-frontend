import { Boton, type VarianteDeBoton } from '../../src/piezas/Boton';
import { Muestra } from './Muestra';

// Los estados que Mati todavía no eligió, iguales para los tres botones.
export const EstadosDeBoton = ({ variante, texto, desde }: { variante: VarianteDeBoton; texto: string; desde: number }) => (
  <>
    <Muestra n={desde} nombre="Presionado" decision="sin decidir">
      <Boton variante={variante} data-muestra="presionado">{texto}</Boton>
    </Muestra>
    <Muestra n={desde + 1} nombre="Con el foco del teclado" decision="sin decidir">
      <Boton variante={variante} data-muestra="foco">{texto}</Boton>
    </Muestra>
    <Muestra n={desde + 2} nombre="Apagado" decision="sin decidir">
      <Boton variante={variante} disabled>{texto}</Boton>
    </Muestra>
    <Muestra n={desde + 3} nombre="Ocupado" decision="sin decidir">
      <Boton variante={variante} ocupado>{texto}</Boton>
    </Muestra>
    <Muestra n={desde + 4} nombre="Texto largo en un teléfono angosto" decision="sin decidir" ancho={240}>
      <Boton variante={variante}>{texto} y avisar a todo el grupo</Boton>
    </Muestra>
  </>
);
