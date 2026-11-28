import { expect, test } from '@playwright/test';
import { ingresar } from './_app';

/**
 * Decisión directa de Mati · 2026-08-23.
 *
 * Inicio usa el nombre completo editable de la sesión en la ranura de
 * identidad.
 *
 * 🔶 C318 · D1034 (2026-11-28) · en el Inicio esa ranura pasa a ser el saludo
 * «Hola, {nombre de pila} 👋»: el logo y el nombre completo salen SÓLO del
 * Inicio (las demás pantallas los conservan). Lo que esta regresión protege
 * sigue igual: la ranura no pisa la campana ni las pestañas, no aparece el
 * `payme_id` y el texto largo se corta con puntos suspensivos. La ranura, la campana y las pestañas ya existían: esta regresión
 * protege que cambiar el dato no altere esa composición ni vuelva a mostrar
 * el `payme_id` propio.
 */
for (const width of [320, 390, 480]) {
  test(`Home muestra el saludo con el nombre de pila sin solapar su header a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await ingresar(page);
    // El helper entra con un email libre y el mock sólo deriva el nombre de
    // pila. Esta fixture completa la misma sesión persistida para acreditar el
    // contrato visual (nombre + apellido) y el camino de reload, sin cambiar
    // la semántica general del mock.
    await page.evaluate(() => {
      const key = 'payme_app_session__mock';
      const raw = localStorage.getItem(key);
      if (!raw) throw new Error('sesión mock ausente');
      const session = JSON.parse(raw) as { user?: { first_name?: string; last_name?: string } };
      if (!session.user) throw new Error('usuario mock ausente');
      session.user.first_name = 'Mati';
      session.user.last_name = 'Verón';
      localStorage.setItem(key, JSON.stringify(session));
    });
    await page.reload();

    const header = page.locator('.hdr-row').first();
    const identidad = header.locator('.hdr-saludo');
    const avisos = page.getByRole('button', { name: 'Avisos', exact: true });

    // D1034 · nombre de pila, nunca el completo (R-30); sin el logo de PayMe.
    await expect(identidad).toHaveText('Hola, Mati 👋');
    await expect(header).not.toContainText('Verón');
    await expect(header.locator('.hdr-mark')).toHaveCount(0);
    await expect(header.locator('.hdr-user')).toHaveCount(0);
    await expect(header).not.toContainText('payme_mx_mati');
    await expect(header.locator('.hdr-id')).toHaveCount(0);
    await expect(avisos).toBeVisible();
    // La única fila no leída del seed era la invitación duplicada. La tarjeta
    // pendiente sigue en Avisos, pero ya no infla el contador del inbox.
    await expect(header.locator('.hdr-badge')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Cuenta', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Estadísticas', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Asociadas', exact: true })).toBeVisible();

    const [headerBox, identidadBox, avisosBox] = await Promise.all([
      header.boundingBox(),
      identidad.boundingBox(),
      avisos.boundingBox(),
    ]);
    expect(headerBox).not.toBeNull();
    expect(identidadBox).not.toBeNull();
    expect(avisosBox).not.toBeNull();
    // El saludo arranca donde arrancaba el logo: en el borde izquierdo de la fila.
    expect(identidadBox!.x).toBeGreaterThanOrEqual(headerBox!.x);
    expect(identidadBox!.x + identidadBox!.width).toBeLessThanOrEqual(avisosBox!.x);
    expect(avisosBox!.x + avisosBox!.width).toBeLessThanOrEqual(headerBox!.x + headerBox!.width);

    await expect(identidad).toHaveCSS('overflow', 'hidden');
    await expect(identidad).toHaveCSS('text-overflow', 'ellipsis');
    await expect(identidad).toHaveCSS('white-space', 'nowrap');
  });
}
