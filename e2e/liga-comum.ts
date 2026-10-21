import { expect, type Browser, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

// Precisa do Supabase configurado (apps/web/.env.local ou URL apontando para um deploy com as variáveis).
export const temSupabase = !!process.env.URL || (existsSync('apps/web/.env.local') && /VITE_SUPABASE_URL=https/.test(readFileSync('apps/web/.env.local', 'utf8')));

export async function novoTreinador(browser: Browser, nome: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${nome}] pageerror`, e.message, e.stack?.split('\n').slice(0, 4).join(' / ')));
  page.on('console', async (m) => m.type() === 'error' && console.log(`[${nome}] console`, (await Promise.all(m.args().map((a) => a.jsonValue().catch(() => '?')))).map(String).join(' | ').slice(0, 1500)));
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  await page.goto('/#/ligas');
  await page.getByRole('button', { name: 'Não tem conta? Cadastre-se' }).click();
  await page.getByLabel('Nome de treinador').fill(nome);
  await page.getByLabel('E-mail').fill(`e2e-${id}@prancheta.test`);
  await page.getByLabel('Senha').fill(`senha-${id}`);
  await page.getByRole('button', { name: 'Criar conta e entrar' }).click();
  await expect(page.getByText('Minhas ligas')).toBeVisible();
  return page;
}

export async function escolherTime(page: Page, clube: string) {
  await page.getByText(clube, { exact: true }).first().click({ timeout: 180_000 });
  await page.getByRole('button', { name: 'Confirmar e entrar' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 180_000 });
}

export const turno = (page: Page) => page.getByText(/turno \d+ ·/).first();

