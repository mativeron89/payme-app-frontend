/** El mensaje de etapa se anuncia fuera de la región ocupada, incluso durante la lectura. */
export function Esqueleto({ descripcionId }: { descripcionId: string }) {
  return (
    <div className="esqueleto-ticket" role="group" aria-busy="true" aria-labelledby={descripcionId}>
      <div className="esqueleto-ticket-papel" aria-hidden="true">
        <span /><span /><span /><span />
      </div>
    </div>
  );
}
