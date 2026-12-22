import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { extractApiError } from '../../api/errors';
import type { Plan, Renglon } from '../../api/viajesItinerario';
import { useToast } from '../../components/ui';
import { useIdioma } from '../../i18n/idioma';
import { planHoy, relojLocal } from './planHoy';

export function PlanEnInicio({ id, abierto }: { id: string; abierto: boolean }) {
  const { t } = useIdioma();
  const toast = useToast();
  const [plan, mostrar] = useState<Plan>();
  const [ahora, actualizar] = useState(() => new Date());
  const [ocupado, bloquear] = useState(false);
  const pedido = useRef<AbortController>();
  useEffect(() => {
    const c = new AbortController();
    pedido.current = c;
    let timer: ReturnType<typeof setTimeout>;
    function tic() {
      const d = new Date();
      actualizar(d);
      clearTimeout(timer);
      timer = setTimeout(tic, 60000 - d.getTime() % 60000);
    }
    tic();
    document.addEventListener('visibilitychange', tic);
    queueMicrotask(() => {
      if (!c.signal.aborted) void api.getItinerario(id, c.signal).then(p => {
        if (!c.signal.aborted) mostrar(p);
      }, () => { /* Sin lectura confirmada no se muestra el plan. */ });
    });
    return () => {
      c.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tic);
    };
  }, [id]);

  async function marcar(a: Renglon) {
    const c = pedido.current;
    if (!abierto || ocupado || !c || c.signal.aborted) return;
    const reloj = relojLocal(new Date());
    if (reloj.fecha_local !== a.fecha) { actualizar(new Date()); return; }
    bloquear(true);
    try {
      const nuevo = await api.marcarActividad(id, a.id, !a.realizado, reloj, c.signal);
      if (!c.signal.aborted) mostrar(nuevo);
    } catch (e) {
      if (c.signal.aborted) return;
      const { status } = extractApiError(e);
      if (status === 403 || status === 404) mostrar(undefined);
      toast(t('No pude guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
    } finally {
      if (!c.signal.aborted) bloquear(false);
    }
  }

  const filas = plan && planHoy(plan, relojLocal(ahora));
  if (!filas?.length) return null;
  const atraso = filas.find(a => a.atraso !== null)?.atraso;
  return <section className="plan-hoy" aria-label={t('Plan de hoy')}>
    <h3>{t('Plan de hoy')}{atraso && <span>{t('+{0} min', atraso)}</span>}</h3>
    {filas.map(a => <label key={a.id}>
      <input type="checkbox" checked={a.realizado} disabled={!abierto || ocupado} onChange={() => void marcar(a)} />
      <span>{a.hora && <time dateTime={a.hora}>{a.hora}</time>}</span>
      <span>{a.titulo}</span>
    </label>)}
  </section>;
}
