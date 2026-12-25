import { Boton } from '../../src/piezas/Boton';
import { EstadosDeBoton } from '../apoyo/EstadosDeBoton';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/1 · Elegido por Mati/Botón principal' };

export const Elegido = () => (
  <Familia
    titulo="Botón principal"
    nota="Mati, 25/12: «Naranja», y relieve en todos. Esquina de 18 px, labio de 3 px, letra de 15 px en negrita y 51 px de alto. Contraste de la letra: 2,96 a 1."
  >
    <Muestra n={1} nombre="Elegido" decision="«Naranja»">
      <Boton variante="principal">Finalizar</Boton>
    </Muestra>
    <Muestra n={2} nombre="Sobre una hoja blanca" decision="«Naranja»" fondo="#fff">
      <Boton variante="principal">Continuar</Boton>
    </Muestra>
    <EstadosDeBoton variante="principal" texto="Finalizar" desde={3} />
  </Familia>
);
