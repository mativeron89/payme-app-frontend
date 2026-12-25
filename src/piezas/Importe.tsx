import { formatMoneda } from '../utils/format';
import './importe.css';

/**
 * Importe (Amount). Propuesta: ninguna pantalla lo usa todavía.
 *
 * Siempre desde centavos enteros: la pieza no hace cuentas, sólo escribe.
 * Si recibe algo que no es un entero, falla en vez de redondear.
 *
 * Los tamaños salen de la familia 17 del inventario: 16 / 700 (el más usado),
 * 28 / 800 («Mi parte», D845) y 40 / 800 (el total grande, D449). El rojo y
 * el verde de un balance, de D245.
 */

/**
 * El texto de un importe: «$840», «$183.39» (decimales sólo si los hay, D181),
 * «−$542», «USD 1,250». El signo menos va delante del símbolo.
 */
export function textoDeImporte(centavos: number, moneda = 'MXN'): string {
  if (!Number.isSafeInteger(centavos)) throw new Error('Importe: se esperan centavos enteros');
  const sinSigno = formatMoneda(Math.abs(centavos), moneda);
  return centavos < 0 ? `−${sinSigno}` : sinSigno;
}

export type TamanoDeImporte = 'chico' | 'mediano' | 'grande';

type Props = {
  /** Centavos enteros. 84000 es $840. */
  centavos: number;
  /** Código de la moneda. Los pesos van sólo con «$». */
  moneda?: string;
  tamano?: TamanoDeImporte;
  /** Un balance: en rojo lo que debes (negativo), en verde lo que te deben. */
  balance?: boolean;
  /** Un importe que ya no vale, al lado del que sí. */
  tachado?: boolean;
};

export function Importe({ centavos, moneda = 'MXN', tamano = 'chico', balance = false, tachado = false }: Props) {
  const texto = textoDeImporte(centavos, moneda);
  const clases = ['pz-importe', `pz-importe--${tamano}`];
  if (balance && centavos < 0) clases.push('pz-importe--deuda');
  if (balance && centavos > 0) clases.push('pz-importe--a-favor');
  if (tachado) {
    clases.push('pz-importe--tachado');
    return <s className={clases.join(' ')}>{texto}</s>;
  }
  return <span className={clases.join(' ')}>{texto}</span>;
}
