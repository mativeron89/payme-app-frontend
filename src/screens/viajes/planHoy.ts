import type { Actividad, Plan, Reloj } from '../../api/viajesItinerario';

const dos = (n: number) => String(n).padStart(2, '0');
export function relojLocal(d: Date): Reloj {
  return { fecha_local: [d.getFullYear(), dos(d.getMonth() + 1), dos(d.getDate())].join('-'),
    hora_local: dos(d.getHours()) + ':' + dos(d.getMinutes()) };
}

function minutos(hora: string) {
  return Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
}

const porHora = (a: { hora: string | null }, b: { hora: string | null }) =>
  (a.hora ?? '99').localeCompare(b.hora ?? '99');

export function planHoy(plan: Plan, reloj: Reloj) {
  return plan.en_inicio === true ? actividadesDeHoy(plan.items, reloj) : [];
}

// La preferencia de Inicio no oculta el plan en la pantalla del viaje.
export function actividadesDeHoy<T extends Actividad & { realizado?: boolean }>(
  items: T[], { fecha_local, hora_local }: Reloj,
) {
  const hoy = items.filter(a => a.fecha === fecha_local).sort(porHora);
  const primera = hoy.find(a => !a.realizado && a.hora !== null && a.hora <= hora_local);
  const base = primera?.hora;
  const demora = base ? minutos(hora_local) - minutos(base) : 0;
  const correr = base && demora > 0 && demora <= 180 && !hoy.some(a => a.realizado && a.hora && a.hora > base);
  return hoy.map(a => {
    if (!correr || !a.hora || (a !== primera && a.hora <= base)) return { ...a, atraso: null };
    const m = Math.min(1439, minutos(a.hora) + demora);
    return { ...a, hora: dos(Math.floor(m / 60)) + ':' + dos(m % 60), atraso: demora };
  }).sort(porHora);
}
