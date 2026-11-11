import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Capturas das telas do jogo no computador para as imagens de divulgação (não é teste de verdade;
 * só roda com VIDEO=<pasta>). Carreira de técnico no Flamengo, partida ao vivo e carreira de jogador.
 */
const OUT = process.env.VIDEO ?? '';
test.skip(!OUT, 'só para capturas de divulgação (VIDEO=<pasta>)');
test.setTimeout(900_000);
test.use({ actionTimeout: 40_000, viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2 });

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const foto = (page: Page, nome: string) => page.screenshot({ path: join(OUT, `${nome}.png`) });

test.beforeEach(async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
      localStorage.setItem('prancheta:novidades-vistas', '2026-11-11a');
    } catch {
      /* */
    }
  });
});

async function ateJogo(page: Page) {
  const hoje = page.getByRole('button', { name: /Jogo hoje/ }).first();
  for (let i = 0; i < 10 && !(await hoje.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 120_000 });
  }
}

test('telas gerais: ranking e leilão', async ({ page }) => {
  await page.goto('/#/ranking');
  await page.waitForTimeout(4000);
  await foto(page, 'd-ranking');
  await page.goto('/#/leilao');
  await page.waitForTimeout(4000);
  await foto(page, 'd-leilao');
});

test('carreira de técnico no Flamengo', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Novo jogo solo').first().click();
  await page.getByText('Flamengo', { exact: true }).first().waitFor({ timeout: 120_000 });
  await page.getByText('Flamengo', { exact: true }).first().click();
  await page.waitForTimeout(800);
  await foto(page, 'd-clubes');
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor');
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await foto(page, 'd-painel');

  for (const [nome, rota] of [
    ['d-tabela', '/#/competicao/BRA_A-2026'],
    ['d-libertadores', '/#/competicao/LIB-2026'],
    ['d-copa', '/#/competicao/CDB-2026'],
    ['d-elenco', '/#/elenco'],
    ['d-tatica', '/#/tatica'],
    ['d-clube', '/#/clube'],
    ['d-calendario', '/#/calendario'],
    ['d-mercado', '/#/mercado'],
  ] as const) {
    await page.goto(rota);
    await page.waitForTimeout(2500);
    await foto(page, nome);
  }
  await page.getByLabel('Buscar por nome ou clube').fill('Neymar');
  await page.waitForTimeout(2000);
  await foto(page, 'd-mercado-busca');

  // partida ao vivo: várias fotos para escolher a melhor (de preferência num gol)
  await page.goto('/#/jogo');
  await ateJogo(page);
  await page.getByRole('button', { name: /Jogo hoje/ }).first().click();
  await page.waitForTimeout(1500);
  await foto(page, 'd-prejogo');
  await page.getByRole('button', { name: /Jogar e assistir/ }).click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '2x' }).click();
  for (let i = 0; i < 40; i++) {
    await esperar(1500);
    await foto(page, `d-partida-${String(i).padStart(2, '0')}`);
  }
});

test('carreira de jogador', async ({ page }) => {
  await page.goto('/#/novo-atleta');
  await page.getByRole('button', { name: /Modo raiz/ }).waitFor({ timeout: 120_000 });
  await page.getByRole('button', { name: /Modo raiz/ }).click();
  await page.getByRole('button', { name: 'ATA: Atacante' }).click().catch(() => {});
  await page.waitForTimeout(600);
  await foto(page, 'd-atleta-criacao');
  await page.getByPlaceholder('Ex.: Ronaldo Nazário').fill('Seu Nome Aqui');
  await page.getByPlaceholder('Ex.: Ronaldinho').fill('Você');
  await page.getByRole('button', { name: 'Sortear meu clube e assinar' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await foto(page, 'd-atleta-painel');
  await page.goto('/#/vida');
  await page.waitForTimeout(2000);
  await foto(page, 'd-atleta-vida');
});
