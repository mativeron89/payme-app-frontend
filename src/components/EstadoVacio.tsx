import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Props = Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'disabled' | 'aria-label' | 'aria-busy'> & {
  titulo: string;
  accion?: ReactNode;
  icono?: IconName;
  inicio?: boolean;
  claseTitulo?: string;
};

export function EstadoVacio({ titulo, accion, icono, inicio, claseTitulo, ...boton }: Props) {
  return (
    <button type="button" className={inicio ? 'aviso-sin-mesas btn' : 'estado-vacio'} {...boton}>
      {icono && <Icon name={icono} size={28} />}
      <span className={inicio ? 'aviso-sin-mesas-titulo' : claseTitulo ?? 'mesa-empty-title'}>{titulo}</span>
      {accion != null && <span className={inicio ? 'aviso-sin-mesas-cuerpo' : 'estado-vacio-accion'}>{accion}</span>}
    </button>
  );
}
