import { test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Gravação das cenas "geral + comunidade" para os Reels (não é teste de verdade; só roda com VIDEO=<pasta>).
 * Tela inicial, convite da comunidade no WhatsApp, ranking de técnicos e novidades. Só leitura.
 */
const OUT = process.env.VIDEO ?? '';
test.skip(!OUT, 'só para gravar vídeos (VIDEO=<pasta>)');
test.setTimeout(600_000);
test.use({ actionTimeout: 40_000 });

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
let inicio = 0;
const segs: Record<string, [number, number]> = {};
const agora = () => (Date.now() - inicio) / 1000;
async function seg(id: string, ms: number, acao?: () => Promise<unknown>) {
  const t0 = agora();
  if (acao) await acao();
  const resto = ms - (agora() - t0) * 1000;
  if (resto > 0) await esperar(resto);
  segs[id] = [t0, agora()];
  writeFileSync(join(OUT, 'segmentos.json'), JSON.stringify(segs, null, 1));
}

test('geral e comunidade: cenas do vídeo', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 594, height: 1056 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
      localStorage.setItem('prancheta:novidades-vistas', '2026-10-30c');
    } catch {
      /* */
    }
  });
  const page = await ctx.newPage();
  await page.goto('/');
  await page.getByText('Novo jogo solo').first().waitFor({ timeout: 120_000 });
  await esperar(1500);
  mkdirSync(join(OUT, 'webm'), { recursive: true });
  await page.screencast.start({ path: join(OUT, 'webm', 'geral.webm'), size: { width: 594, height: 1056 }, quality: 95, fps: 30 });
  inicio = Date.now();
  try {
    // tela inicial: topo e os modos de jogo
    await seg('g_inicio', 4000);
    await seg('g_modos', 7000, async () => {
      for (let i = 0; i < 14; i++) {
        await page.mouse.wheel(0, 70);
        await esperar(160);
      }
    });
    // o convite da comunidade no WhatsApp
    const comunidade = page.getByText('Comunidade no WhatsApp').first();
    await comunidade.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -200));
    await seg('g_comunidade', 5000);

    // ranking de técnicos
    await page.goto('/#/ranking');
    await esperar(2500);
    await seg('g_ranking', 6000, async () => {
      await esperar(1500);
      for (let i = 0; i < 10; i++) {
        await page.mouse.wheel(0, 60);
        await esperar(180);
      }
    });

    // novidades do jogo
    await page.goto('/#/novidades');
    await esperar(2000);
    await seg('g_novidades', 7000, async () => {
      await esperar(1200);
      for (let i = 0; i < 20; i++) {
        await page.mouse.wheel(0, 80);
        await esperar(160);
      }
    });
  } finally {
    await page.screencast.stop().catch(() => {});
    await ctx.close();
  }
});
