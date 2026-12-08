import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './_app';
import { codificarQr } from '../src/qr/codificarQr';

async function png(page: Page, texto: string | null) {
  const modulos = texto === null ? [] : codificarQr(texto)!.modulos;
  const url = await page.evaluate(m => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (m.length + 12) * 8;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = 'black';
    m.forEach((fila,y) => fila.forEach((v,x) => { if (v) ctx.fillRect((x+6)*8,(y+6)*8,8,8); }));
    return canvas.toDataURL('image/png');
  },modulos);
  return { name:'qr-sintetico.png', mimeType:'image/png', buffer:Buffer.from(url.split(',')[1],'base64') };
}

for (const ancho of [320,375,390]) {
  test.describe(`lector de Inicio a ${ancho} px`, () => {
    test.use({ viewport:{width:ancho,height:844} });
    test('el QR lleva al ingreso sin sesión y después retoma la mesa invitada', async ({ page, baseURL }) => {
      await ingresar(page);
      await page.addStyleTag({ content: 'html { font-size: 125%; -webkit-text-size-adjust: 125%; }' });
      const mesa = 'PA-2847';
      const link = await page.evaluate(async code => {
        const ruta = '/src/api/mock/mockApi.ts';
        const { mockCreateInvitation } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/mockApi');
        const invitacion = await mockCreateInvitation(code, crypto.randomUUID());
        if (!invitacion.link) throw new Error('El mock no emitió el link');
        return invitacion.link;
      }, mesa);
      const archivo = await png(page, link);
      await page.getByRole('button', { name: 'Escanear QR de la mesa', exact: true }).click();
      // Inicio requiere cuenta. Simular la pérdida de sesión con la cámara abierta
      // y la reapertura en frío de la ruta que efectivamente entrega el lector.
      await page.evaluate(() => {
        localStorage.removeItem('payme_app_session__mock');
        const reabrir = (evento: Event) => {
          if (!location.hash.startsWith('#/mesa/')) return;
          evento.stopImmediatePropagation();
          location.reload();
        };
        window.addEventListener('popstate', reabrir, { capture: true });
        window.addEventListener('hashchange', reabrir, { capture: true });
      });
      await page.locator('input[data-camara]').setInputFiles(archivo);
      await expect(page.getByText('Te invitaron a una mesa', { exact: true })).toBeVisible();
      await expect(page.locator('.mesa-selection-title')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('payme_app_session__mock') === null)).toBe(true);
      await page.getByRole('button', { name: 'Ya tengo cuenta · Entrar', exact: true }).click();
      await page.getByLabel('Email', { exact: true }).fill('invitado-qr@example.test');
      await page.getByLabel('Contraseña', { exact: true }).fill('demo-e2e');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await expect(page).toHaveURL(new URL('/mesa/' + mesa, baseURL).href);
      await expect(page.locator('.mesa-selection-title')).toBeVisible();
    });

    test('código, lectura, rechazo, reintento y mesa del mock con sesión', async ({page}) => {
      await ingresar(page);
      await page.addStyleTag({content:'html { font-size: 125%; -webkit-text-size-adjust: 125%; }'});
      const codigo = page.getByRole('button',{name:'Unirme con código',exact:true});
      const qr = page.getByRole('button',{name:'Escanear QR de la mesa',exact:true});
      const a = (await codigo.boundingBox())!, b = (await qr.boundingBox())!;
      expect(a.width).toBe(b.width);
      expect(a.y).toBe(b.y);
      expect(a.x+a.width).toBeLessThan(b.x);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
      const dir = ancho === 390 && process.env.PAYME_E2E_CAPTURAS;
      const capturar = async (estado: string) => {
        if (dir) await page.screenshot({path:`${dir}/c367-${estado}.png`, animations:'disabled'});
      };
      await qr.scrollIntoViewIfNeeded();
      await capturar('inicio');
      await codigo.click();
      await expect(page.locator('.unirse-input')).toBeVisible();
      await codigo.click();
      const inicio = page.url();
      const archivo = await png(page,'https://ejemplo.invalid/#/mesa/PA-2847');
      // Sostener sólo la carga del módulo local para fotografiar el estado transitorio.
      let seguir!: () => void;
      const permiso = new Promise<void>(r => { seguir = r; });
      await page.route('**/decodificarQr.worker.ts*', async ruta => { await permiso; await ruta.continue(); }, {times:1});
      await qr.click();
      await page.locator('input[data-camara]').setInputFiles(archivo);
      try {
        await expect(page.getByRole('button',{name:'Leyendo el QR…'})).toBeDisabled();
        await expect(page.getByText('Leyendo el QR…', { exact: true })).toHaveAttribute('aria-live', 'polite');
        await capturar('leyendo');
      } finally { seguir(); }
      const aviso = page.locator('.escanear-qr').getByRole('alert');
      await expect(aviso).toHaveText('Ese QR no es de una mesa de PayMe.');
      const medidas = await aviso.evaluate(el => {
        const css = getComputedStyle(el);
        const boton = el.nextElementSibling!;
        return {
          fuente: css.fontSize, margen: css.marginBottom,
          hueco: boton.getBoundingClientRect().top - el.getBoundingClientRect().bottom,
          ajusteTexto: getComputedStyle(document.documentElement).getPropertyValue('-webkit-text-size-adjust'),
        };
      });
      expect(medidas).toEqual({ fuente: '17.5px', margen: '8px', hueco: 8, ajusteTexto: '125%' });
      test.info().annotations.push({ type: 'estilo del aviso', description: JSON.stringify(medidas) });
      expect(page.url()).toBe(inicio);
      await capturar('otro-origen');
      const reintento = page.getByRole('button',{name:'Probar de nuevo'});
      await reintento.click();
      await page.locator('input[data-camara]').setInputFiles(await png(page,null));
      await expect(page.getByText('No pudimos leer el QR.',{exact:false})).toBeVisible();
      expect(page.url()).toBe(inicio);
      await capturar('ilegible');
      await reintento.click();
      await page.locator('input[data-camara]').setInputFiles(await png(page,new URL(inicio).origin+'/#/mesa/PA-2847'));
      await expect(page).toHaveURL(/\/mesa\/PA-2847$/);
      await expect(page.locator('.mesa-selection-title')).toBeVisible();
    });
  });
}
