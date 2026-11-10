import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Gravação das cenas do leilão para os Reels (não é teste de verdade; só roda com VIDEO=<pasta>). Treino com 7 bots. */
const OUT = process.env.VIDEO ?? '';
test.skip(!OUT, 'só para gravar vídeos (VIDEO=<pasta>)');
test.setTimeout(1_500_000);
test.use({ actionTimeout: 30_000 });

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
let inicio = 0;
const segs: Record<string, [number, number]> = {};
const agora = () => (Date.now() - inicio) / 1000;
const salvar = () => writeFileSync(join(OUT, 'segmentos.json'), JSON.stringify(segs, null, 1));
async function seg(id: string, ms: number, acao?: () => Promise<unknown>) {
  const t0 = agora();
  if (acao) await acao();
  const resto = ms - (agora() - t0) * 1000;
  if (resto > 0) await esperar(resto);
  segs[id] = [t0, agora()];
  salvar();
}

test('leilão com bots: cenas do vídeo', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 594, height: 1056 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('prancheta-x1-nome', 'Você');
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
      localStorage.setItem('prancheta:novidades-vistas', '2026-11-10a');
    } catch {
      /* */
    }
  });
  const page = await ctx.newPage();
  mkdirSync(join(OUT, 'webm'), { recursive: true });
  await page.goto('/#/leilao');
  await page.getByRole('button', { name: 'Treinar', exact: true }).waitFor({ timeout: 120_000 });
  await esperar(800);
  await page.screencast.start({ path: join(OUT, 'webm', 'leilao.webm'), size: { width: 594, height: 1056 }, quality: 95, fps: 30 });
  inicio = Date.now();
  try {
    await seg('regras', 4500);
    await page.getByRole('button', { name: 'Treinar', exact: true }).click();
    await page.getByLabel('Número de bots').waitFor();
    // os dois modos: Mundo e Brasileirão (Séries A e B)
    await seg('sala', 6000, async () => {
      await esperar(700);
      await page.getByRole('group', { name: 'Jogadores do leilão' }).getByRole('button', { name: 'Mundo' }).click();
      await esperar(1600);
      await page.getByRole('group', { name: 'Jogadores do leilão' }).getByRole('button', { name: 'Brasileirão' }).click();
      await esperar(1200);
      await page.getByLabel('Número de bots').fill('7');
      await esperar(900);
    });
    await page.getByRole('button', { name: 'Começar o leilão' }).click();
    const lote = page.getByLabel('Jogador em leilão');
    await expect(lote).toBeVisible({ timeout: 120_000 });

    // leilão: disputa quem é bom; a parte gravada para o vídeo são os primeiros 75 s
    const fechou = page.getByRole('heading', { name: 'Time fechado!' });
    const t0 = agora();
    let marcou = false;
    // momentos-chave, marcados quando acontecem (cada um vira um clipe): [segundos antes, segundos depois]
    const marca = (id: string, antes: number, depois: number) => {
      if (segs[id]) return;
      segs[id] = [Math.max(0, agora() - antes), agora() + depois];
      salvar();
    };
    const marcos = async () => {
      if (!segs.m_levando && (await lote.getAttribute('data-levando').catch(() => null)) === 'eu') marca('m_levando', 0.4, 4.6);
      if (!segs.m_cobriram && (await page.getByRole('alert').filter({ hasText: 'Cobriram o seu lance!' }).isVisible().catch(() => false))) marca('m_cobriram', 0.8, 3);
      if (!segs.m_vendido && (await page.getByRole('status').filter({ hasText: /Vendido!/ }).isVisible().catch(() => false))) marca('m_vendido', 0.4, 3.2);
      if (!segs.m_campinho && (await page.locator('[data-vaga="cheia"]').count().catch(() => 0)) >= 4) marca('m_campinho', 0, 4.5);
      // rola até a lista de técnicos (saldo de cada um) e volta
      if (segs.m_campinho && !segs.m_tecnicos && agora() - segs.m_campinho[1] > 2) {
        await page.mouse.wheel(0, 560);
        await esperar(300);
        marca('m_tecnicos', 0, 3.4);
        await esperar(3400);
        await page.mouse.wheel(0, -560);
        await esperar(300);
      }
      if (!segs.m_tempo) {
        const s = Number(((await page.getByLabel('Segundos restantes').textContent().catch(() => '')) ?? '').replace(/\D/g, ''));
        if (s >= 1 && s <= 3) marca('m_tempo', 1.2, 3.2);
      }
    };
    for (let i = 0; i < 12_000 && !(await fechou.isVisible().catch(() => false)); i++) {
      if (!marcou && agora() - t0 > 75) {
        segs.lances = [t0, agora()];
        salvar();
        marcou = true;
      }
      if (agora() - t0 < 240) await marcos();
      const lance = page.getByRole('button', { name: /^Dar lance de \d+ reais$/ }).and(page.locator(':enabled')).first();
      if (await lance.isVisible().catch(() => false)) {
        // com calma para o lance aparecer no vídeo
        await esperar(marcou ? 50 : 650);
        await lance.click({ timeout: 700 }).catch(() => {});
      } else await esperar(120);
    }
    if (!marcou) {
      segs.lances = [t0, agora()];
      salvar();
    }
    await expect(fechou).toBeVisible();
    await seg('elenco', 6000, async () => {
      await esperar(2500);
      await page.mouse.wheel(0, 420);
    });
    await page.getByRole('button', { name: 'Pronto para o apito' }).click();

    const pronto = page.getByRole('button', { name: 'Pronto para a rodada' });
    await pronto.waitFor({ timeout: 60_000 });
    await seg('rodada', 4500);
    await pronto.click();
    // a contagem: as partidas de todos começam juntas, na hora marcada
    await page.getByText(/Todas as partidas começam juntas/).waitFor({ timeout: 30_000 });
    await seg('juntas', 3000);
    // a partida começa sozinha, em 4x, e é só assistir
    await page.getByRole('button', { name: /Pausar/ }).waitFor({ timeout: 30_000 });
    await seg('partida', 14_000);

    // resto do campeonato sem câmera: pula para o fim de cada partida
    const campeao = page.getByText(/é o campeão do leilão|Você é o campeão!/);
    for (let i = 0; i < 1500 && !(await campeao.isVisible().catch(() => false)); i++) {
      const fim = page.getByRole('button', { name: 'Ir para o fim' });
      if (await fim.isVisible().catch(() => false)) await fim.click({ timeout: 1000 }).catch(() => {});
      if (await pronto.isEnabled({ timeout: 50 }).catch(() => false)) await pronto.click({ timeout: 1000 }).catch(() => {});
      await esperar(300);
    }
    await expect(campeao).toBeVisible();
    await seg('campeao', 6000);
  } finally {
    await page.screencast.stop().catch(() => {});
    await ctx.close();
  }
});
