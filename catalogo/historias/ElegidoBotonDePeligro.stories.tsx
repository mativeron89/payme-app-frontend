import { Boton } from '../../src/piezas/Boton';
import { EstadosDeBoton } from '../apoyo/EstadosDeBoton';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/1 · Elegido por Mati/Botón de peligro' };

export const Elegido = () => (
  <Familia
    titulo="Botón de peligro"
    nota="Para cerrar, salir y borrar. Mati, 25/12: «B, con relieve». Rosa con letra roja, ancho completo y sin candado. Contraste de la letra: 4,63 a 1."
  >
    <Muestra n={1} nombre="Elegido" decision="«B, con relieve»">
      <Boton variante="peligro">Cerrar mesa</Boton>
    </Muestra>
    <Muestra n={2} nombre="En una confirmación, arriba del secundario" decision="«B, con relieve»" fondo="#fff">
      <div style={{ display: 'grid', gap: 12 }}>
        <Boton variante="peligro">Cerrar viaje</Boton>
        <Boton variante="secundario">Revisar tickets</Boton>
      </div>
    </Muestra>
    <EstadosDeBoton variante="peligro" texto="Cerrar viaje" desde={3} />
  </Familia>
);
