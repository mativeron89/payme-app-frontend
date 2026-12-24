import { expect, test, type Page } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';

const listas = [
  ['amigos', 'getFriends', 'friends', 'friends', 'Todavía no agregaste amigos.', "You haven't added any friends yet."],
  ['grupos', 'getGroups', 'groups', 'groups', 'Todavía no tienes grupos.', 'No groups yet.'],
  ['avisos', 'getNotifications', 'notifications', 'notifications', 'No tienes avisos.', 'You have no notifications.'],
  ['tarjetas', 'getPaymentMethods', 'payment_methods', 'cards', 'Todavía no guardaste ninguna tarjeta.', "You haven't saved any cards yet."],
] as const;

for (const [lista, metodo, campo, nombre, vacio, empty] of listas) {
  for (const en of [false, true]) {
    test(`D1273 · ${lista} ${en ? 'EN' : 'ES'}: falla, reintento y vacío confirmado`, async ({ page }) => {
      await ingresar(page, { sinInvitaciones: true });
      if (en) {
        await page.goto('/#/mas');
        await page.getByRole('button', { name: 'EN', exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      }
      await page.evaluate(({ metodo, campo }) => {
        const ruta = '/src/api/index.ts';
        return import(/* @vite-ignore */ ruta).then(({ api }) => {
          api[metodo] = async () => { throw new Error('sin conexión'); };
          if (campo === 'notifications') api.getPendingInvitations = async () => ({ invitations: [] });
        });
      }, { metodo, campo });
      await irEnLaApp(page, lista === 'grupos' ? '/amigos' : '/' + lista);
      if (lista === 'grupos') await page.getByRole('tab', { name: en ? 'Groups' : 'Grupos' }).click();
      const aviso = page.getByText(en ? `We couldn't load your ${nombre}.` : `No pudimos cargar tus ${lista}.`, { exact: true });
      const sinFilas = page.getByText(en ? empty : vacio, { exact: true });
      await expect(aviso).toBeVisible();
      await expect(sinFilas).toHaveCount(0);
      await page.evaluate(async ({ metodo, campo }) => {
        const ruta = '/src/api/index.ts';
        const { api } = await import(/* @vite-ignore */ ruta);
        api[metodo] = async () => ({ [campo]: [] });
      }, { metodo, campo });
      const boton = page.getByRole('button', { name: en ? 'Retry' : 'Reintentar', exact: true });
      expect((await boton.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await boton.click();
      await expect(sinFilas).toBeVisible();
      await expect(aviso).toHaveCount(0);
    });
  }
}

type Lista = typeof listas[number];
type VentanaDePrueba = Window & { liberarCarga?: () => void };

async function abrirLista(page: Page, [lista]: Lista) {
  await irEnLaApp(page, lista === 'grupos' ? '/amigos' : '/' + lista);
  if (lista === 'grupos') await page.getByRole('tab', { name: 'Grupos' }).click();
}

async function filasDePrueba(page: Page, caso: Lista, modo: 'normal' | 'falla' | 'cruzadas') {
  const [, metodo, campo] = caso;
  await page.evaluate(async ({ metodo, campo, modo }) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta);
    const fila = (nombre: string, numero: string) => ({
      id: nombre, full_name: nombre, first_name: nombre, last_name: '', has_avatar: false,
      name: nombre, icon: '★', member_count: 0, bank_name: nombre, brand: 'visa',
      last_four: numero, is_default: false, body: nombre, type: 'mesa_expired',
      created_at: '2026-01-01T00:00:00Z', payload: null, read_at: null,
    });
    const primera = fila('Alfa', '1111');
    api.getGroup = async () => ({ group: primera, members: [] });
    api.createGroup = api.markAllNotificationsRead = api.setDefaultPaymentMethod = async () => ({});
    api.deleteGroup = api.blockUser = api.removePaymentMethod = async () => ({});
    let retener = modo === 'cruzadas';
    api[metodo] = async () => {
      if (modo === 'falla') throw new Error('red');
      if (retener) {
        retener = false;
        await new Promise<void>(resolve => { (window as VentanaDePrueba).liberarCarga = resolve; });
        return { [campo]: [fila('Tardía', '3333')] };
      }
      return { [campo]: modo === 'normal' ? [primera, fila('Beta', '2222')] : [fila('Vigente', '4444')] };
    };
  }, { metodo, campo, modo });
}

for (const caso of [listas[0], listas[1]]) {
  test('D1273 · la copia de ' + caso[0] + ' sobrevive dos fallas y se revalida', async ({ page }) => {
    await ingresar(page, { sinInvitaciones: true });
    await filasDePrueba(page, caso, 'normal');
    await abrirLista(page, caso);
    const fila = page.getByText('Alfa', { exact: true });
    await expect(fila).toBeVisible();
    await page.getByRole('button', { name: 'Inicio', exact: true }).click();
    await expect(fila).toHaveCount(0);
    await filasDePrueba(page, caso, 'falla');
    await abrirLista(page, caso);
    const error = page.getByText('No pudimos cargar tus ' + caso[0] + '.', { exact: true });
    const reintentar = page.getByRole('button', { name: 'Reintentar', exact: true });
    for (let i = 0; i < 2; i++) {
      await expect(error).toBeVisible();
      await expect(fila).toBeVisible();
      await expect(reintentar).toBeEnabled();
      if (i === 1) await filasDePrueba(page, caso, 'normal');
      await reintentar.click();
    }
    await expect(error).toHaveCount(0);
    await expect(fila).toBeVisible();
  });
}

for (const caso of listas) {
  test('D1273 · ' + caso[0] + ' conserva sólo la otra fila si la recarga falla tras confirmar', async ({ page }) => {
    await ingresar(page, { sinInvitaciones: true });
    await filasDePrueba(page, caso, 'normal');
    await abrirLista(page, caso);
    await expect(page.getByText('Beta', { exact: true })).toBeVisible();
    await filasDePrueba(page, caso, 'falla');
    if (caso[0] === 'tarjetas') {
      page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: 'Quitar tarjeta 1111' }).click();
    } else if (caso[0] === 'avisos') {
      await page.evaluate(async () => {
        const ruta = '/src/api/index.ts';
        const errores = '/src/api/http.ts';
        const { api } = await import(/* @vite-ignore */ ruta);
        const { HttpError } = await import(/* @vite-ignore */ errores);
        api.deleteNotification = async () => { throw new HttpError(404, null); };
      });
      await page.getByRole('button', { name: 'Borrar notificación', exact: true }).first().click();
    } else if (caso[0] === 'amigos') {
      const info = page.getByRole('button', { name: 'Información de Alfa', exact: true });
      await info.focus();
      await info.press('Enter');
      await page.getByRole('button', { name: 'Bloquear', exact: true }).click();
      await page.getByRole('dialog', { name: /^¿Bloquear a Alfa/ }).getByRole('button', { name: 'Bloquear' }).click();
    } else {
      await page.getByRole('button', { name: /Alfa/ }).click();
      await page.getByRole('button', { name: 'Eliminar grupo' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
    }
    await expect(page.getByText('No pudimos cargar tus ' + caso[0] + '.', { exact: true })).toBeVisible();
    await expect(page.getByText('Alfa', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Beta', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar', exact: true })).toBeEnabled();
  });
}

for (const caso of listas) {
  test('D1273 · ' + caso[0] + ' descarta una respuesta anterior de la misma cuenta', async ({ page }) => {
    await ingresar(page, { sinInvitaciones: true });
    await filasDePrueba(page, caso, 'normal');
    await abrirLista(page, caso);
    await expect(page.getByText('Alfa', { exact: true })).toBeVisible();
    await filasDePrueba(page, caso, 'cruzadas');
    async function recargar(i: number) {
      switch (caso[0]) {
        case 'amigos':
          await page.evaluate(() => { window.dispatchEvent(new Event('focus')); });
          break;
        case 'grupos':
          await page.getByRole('button', { name: 'Nuevo grupo' }).click();
          await page.getByPlaceholder('Nombre (Familia, Trabajo…)').fill('Grupo ' + i);
          await page.getByRole('button', { name: 'Crear', exact: true }).click();
          break;
        case 'avisos':
          await page.getByRole('button', { name: 'Marcar leídos' }).click();
          break;
        case 'tarjetas':
          await page.getByRole('button', { name: 'Hacer principal' }).nth(i).click();
      }
    }
    await recargar(0);
    await page.waitForFunction(() => !!(window as VentanaDePrueba).liberarCarga);
    await recargar(1);
    const vigente = page.getByText('Vigente', { exact: true });
    await expect(vigente).toBeVisible();
    await page.evaluate(async () => {
      (window as VentanaDePrueba).liberarCarga!();
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    await expect(vigente).toBeVisible();
    await expect(page.getByText('Tardía', { exact: true })).toHaveCount(0);
  });
}

test('D1273 · la invitación nueva responde aunque la copia de avisos siga inerte', async ({ page }) => {
  await ingresar(page, { sinInvitaciones: true });
  await filasDePrueba(page, listas[2], 'normal');
  await abrirLista(page, listas[2]);
  await expect(page.getByText('Alfa', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();
  await expect(page.locator('.avisos-lista')).toHaveCount(0);
  await filasDePrueba(page, listas[2], 'falla');
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta);
    api.getPendingInvitations = async () => ({ invitations: [{ id: 'nueva', mesa_joinable: true }] });
  });
  await abrirLista(page, listas[2]);
  await expect(page.getByText('No pudimos cargar tus avisos.')).toBeVisible();
  await expect(page.locator('.avisos-lista')).toHaveAttribute('inert', '');
  await expect(page.locator('.avisos-actions')).toHaveAttribute('inert', '');
  await page.getByRole('button', { name: 'Sumarme', exact: true }).click({ trial: true });
});
