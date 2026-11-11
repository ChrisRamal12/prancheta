import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** Capturas da tela inicial para conferir o visual (só roda com VIDEO=<pasta>). */
const OUT = process.env.VIDEO ?? '';
test.skip(!OUT, 'só para conferir o visual (VIDEO=<pasta>)');

for (const [nome, vp] of [
  ['celular', { width: 390, height: 844 }],
  ['celular-pequeno', { width: 360, height: 740 }],
  ['desktop', { width: 1366, height: 860 }],
] as const) {
  test(`landing ${nome}`, async ({ browser }) => {
    mkdirSync(OUT, { recursive: true });
    const ctx = await browser.newContext({ viewport: vp, isMobile: nome !== 'desktop', hasTouch: nome !== 'desktop' });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('prancheta-convite-conta', String(Date.now()));
        localStorage.setItem('prancheta:novidades-vistas', '2026-11-10a');
      } catch {
        /* */
      }
    });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 60_000 });
    // o leilão de exemplo em três momentos: levando, cobriram, perto do fim
    await page.waitForTimeout(2300);
    await page.screenshot({ path: join(OUT, `${nome}-1-levando.png`) });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, `${nome}-2-cobriram.png`) });
    await page.waitForTimeout(8800);
    await page.screenshot({ path: join(OUT, `${nome}-3-perto-do-fim.png`) });
    await page.screenshot({ path: join(OUT, `${nome}-4-pagina.png`), fullPage: true });
    // sem erros e sem rolagem horizontal
    const larg = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, tela: window.innerWidth }));
    expect(larg.doc).toBeLessThanOrEqual(larg.tela + 1);
    await ctx.close();
  });
}
