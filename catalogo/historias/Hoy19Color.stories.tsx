import type { ReactNode } from 'react';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/19 · Color' };

// El valor sale del CSS de la app en el momento de mostrarlo; los que no tienen nombre están escritos a mano en el CSS.
const leer = (nombre: string) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
const Color = ({ nombres, suelto, nota }: { nombres?: string[]; suelto?: string; nota?: string }) => {
  const valor = nombres ? leer(nombres[0] ?? '') : suelto ?? '';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 0' }}>
      <span aria-hidden="true" style={{ flex: 'none', width: 56, height: 56, borderRadius: 8, background: valor, border: '1px solid #cbd5e1' }} />
      <span style={{ fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text)' }}>
        <b style={{ fontFamily: 'var(--font-mono)' }}>{valor}</b>
        <br />
        {nombres ? nombres.join(' y ') : 'sin nombre, escrito a mano'}
        {nota && <><br /><span style={{ color: 'var(--text-muted)' }}>{nota}</span></>}
      </span>
    </div>
  );
};
const Grupo = ({ children }: { children: ReactNode }) => <div style={{ background: 'var(--surface)', borderRadius: 10, padding: '6px 12px' }}>{children}</div>;

export const Hoy = () => (
  <Familia titulo="19 · Color" nota="65 valores distintos a la vista según el inventario. Aquí van los que el CSS de la app tiene con nombre y algunos escritos a mano, agrupados y numerados como la lámina. El valor está leído del CSS; las veces son las del inventario.">
    <Muestra n={1} nombre="Azul de la marca" donde="Letra, botones y encabezado" decision="D1023">
      <Grupo><Color nombres={['--navy', '--action', '--text']} nota="Es la letra más usada: 2360 veces. Tres nombres para el mismo color." /></Grupo>
    </Muestra>

    <Muestra n={2} nombre="Naranja: el círculo de escanear" donde="Inicio" decision="D694, D1023">
      <Grupo>
        <Color nombres={['--escanear-inicio']} nota="Donde empieza el degradé." />
        <Color suelto="#cf4f17" nota="Donde termina el degradé." />
      </Grupo>
    </Muestra>

    <Muestra n={3} nombre="Naranja: botones" donde="Entrar, Crear mesa, Tu mesa" decision="D236, D373, D945">
      <Grupo><Color nombres={['--brand', '--orange']} nota="Letra blanca encima: 2,96 a 1, no llega a 4,5 (es lo ratificado). Letra azul encima: 5,58." /></Grupo>
    </Muestra>

    <Muestra n={4} nombre="Naranja: puntos y letra elegida" donde="Barra de abajo, Amigos, Entrar" decision="Sin decisión encontrada">
      <Grupo>
        <Color nombres={['--brand-ink', '--orange-txt']} nota="Como letra: 49 veces." />
        <Color suelto="#f25c25" />
      </Grupo>
    </Muestra>

    <Muestra n={5} nombre="Turquesa claro" donde="Logo, Tu mesa, Avisos" decision="D1023">
      <Grupo><Color nombres={['--teal', '--action-2']} nota="Como letra: 101 veces. Sobre blanco da 2,97 a 1: no llega." /></Grupo>
    </Muestra>

    <Muestra n={6} nombre="Turquesa oscuro" donde="Enlaces y botones" decision="AF-36">
      <Grupo><Color nombres={['--link', '--teal-txt']} nota="Como letra: 292 veces. Sobre blanco da 5,05 a 1: llega." /></Grupo>
    </Muestra>

    <Muestra n={7} nombre="Otros tres casi turquesa" donde="Viaje, Viajes, Amigos" decision="Sin decisión encontrada">
      <Grupo>
        <Color suelto="#0f766e" nota="Uno de los seis colores de viaje." />
        <Color nombres={['--info']} />
        <Color suelto="#086468" />
      </Grupo>
    </Muestra>

    <Muestra n={8} nombre="Dos celestes casi iguales" donde="Avisos, Solicitudes" decision="Sin decisión encontrada">
      <Grupo>
        <Color nombres={['--teal-l']} />
        <Color nombres={['--info-tint']} />
      </Grupo>
    </Muestra>

    <Muestra n={9} nombre="Rojo: deudas y errores" donde="Viaje, Inicio, Mesa" decision="D245">
      <Grupo><Color nombres={['--danger']} /></Grupo>
    </Muestra>

    <Muestra n={10} nombre="Otros tres rojos" donde="Tu mesa, Tutorial, Cerrar mesa" decision="D181 (sólo el primero)">
      <Grupo>
        <Color suelto="#9b3a26" />
        <Color suelto="#991b1b" />
        <Color nombres={['--red']} />
      </Grupo>
    </Muestra>

    <Muestra n={11} nombre="Cuatro rosas casi iguales" donde="Errores y avisos" decision="D181 y D240 (los dos primeros)">
      <Grupo>
        <Color nombres={['--danger-tint', '--danger-l']} />
        <Color suelto="#fdecea" />
        <Color nombres={['--red-l']} />
        <Color nombres={['--brand-soft', '--orange-l']} />
      </Grupo>
    </Muestra>

    <Muestra n={12} nombre="Dos marrones" donde="Entrar, Elige tu usuario, Mesa" decision="Sin decisión encontrada">
      <Grupo>
        <Color nombres={['--warning']} />
        <Color suelto="#7c2d12" />
      </Grupo>
    </Muestra>

    <Muestra n={13} nombre="Dos amarillos" donde="Entrar, Viajes, Mesa" decision="Sin decisión encontrada">
      <Grupo>
        <Color nombres={['--warning-tint']} />
        <Color suelto="#fef3c7" />
      </Grupo>
    </Muestra>

    <Muestra n={14} nombre="Tres verdes" donde="Ticket, Amigos, Crear mesa" decision="Sin decisión encontrada">
      <Grupo>
        <Color nombres={['--success']} />
        <Color nombres={['--green']} />
        <Color nombres={['--channel-whatsapp']} />
      </Grupo>
    </Muestra>

    <Muestra n={15} nombre="Cuatro grises de letra" donde="La mayoría de las pantallas" decision="D1023 (el primero)">
      <Grupo>
        <Color nombres={['--text-muted']} nota="Como letra: 1195 veces. Sobre blanco da 6,29 a 1: llega." />
        <Color nombres={['--gray-txt']} />
        <Color nombres={['--gray-d']} />
        <Color nombres={['--text-faint']} />
      </Grupo>
    </Muestra>

    <Muestra n={16} nombre="Gris de borde que se ve" donde="Campos de Entrar, Viajes, Crear mesa" decision="Sin decisión encontrada">
      <Grupo><Color nombres={['--border-control']} nota="Sobre blanco da 3,51 a 1: llega a 3, el mínimo para bordes." /></Grupo>
    </Muestra>

    <Muestra n={17} nombre="Dos grises de borde que casi no se ven" donde="Viajes, Más, Amigos" decision="Sin decisión encontrada">
      <Grupo>
        <Color nombres={['--border']} nota="Sobre blanco da 1,22 a 1: no llega." />
        <Color nombres={['--gray-b']} nota="Es el de las flechas de Grupos: 1,48 a 1." />
      </Grupo>
    </Muestra>

    <Muestra n={18} nombre="Tres grises de fondo" donde="Fondo, botones, notas" decision="D1023 (el fondo)">
      <Grupo>
        <Color nombres={['--bg']} />
        <Color nombres={['--gray-l']} />
        <Color nombres={['--surface-2']} />
      </Grupo>
    </Muestra>
  </Familia>
);
