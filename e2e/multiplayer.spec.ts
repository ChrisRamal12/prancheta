import { test, expect, type Browser, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';

// Precisa do Supabase configurado (apps/web/.env.local ou URL apontando para um deploy com as variáveis).
const temSupabase = !!process.env.URL || (existsSync('apps/web/.env.local') && /VITE_SUPABASE_URL=https/.test(readFileSync('apps/web/.env.local', 'utf8')));

async function novoTreinador(browser: Browser, nome: string): Promise<Page> {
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

async function escolherTime(page: Page, clube: string, selecao: RegExp) {
  await page.getByText(clube, { exact: true }).first().click({ timeout: 180_000 });
  await page.getByRole('button', { name: selecao }).first().click();
  await page.getByRole('button', { name: 'Confirmar e entrar' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 180_000 });
}

const turno = (page: Page) => page.getByText(/turno \d+ ·/).first();

test.skip(!temSupabase, 'Supabase não configurado');

test('liga com 2 treinadores: convite, times diferentes, maioria, trava e forçar avanço', async ({ browser }) => {
  const admin = await novoTreinador(browser, 'Admin E2E');
  await admin.getByRole('button', { name: 'Nova liga' }).click();
  await admin.getByLabel('Nome da liga').fill('Liga E2E');
  await admin.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await escolherTime(admin, 'Flamengo', /Brasil/);
  await admin.goto('/#/liga');
  const codigo = (await admin.locator('code').first().textContent())!.trim();
  expect(codigo).toMatch(/^[0-9A-F]{8}$/);

  const amigo = await novoTreinador(browser, 'Amigo E2E');
  await amigo.getByPlaceholder('Ex.: 3F9A1C2B').fill(codigo);
  await amigo.getByRole('button', { name: 'Entrar na liga' }).click();
  await escolherTime(amigo, 'Palmeiras', /Argentina/);
  await amigo.goto('/#/liga');

  // dois membros, cada um com seu clube
  await expect(admin.getByText('palmeiras')).toBeVisible();
  await expect(amigo.getByText('flamengo')).toBeVisible();
  await expect(turno(admin)).toHaveText(/turno 0/);

  // 1 de 2 pronto não é maioria
  await admin.getByRole('button', { name: /^Pronto/ }).click();
  await expect(amigo.getByRole('button', { name: /Pronto.*1\/2/ })).toBeVisible();
  await expect(turno(admin)).toHaveText(/turno 0/);
  // 2 de 2: avança sozinho
  await amigo.getByRole('button', { name: /^Pronto/ }).click();
  await expect(turno(admin)).toHaveText(/turno 1/);
  await expect(turno(amigo)).toHaveText(/turno 1/);

  // admin trava: maioria não avança mais
  await admin.getByRole('button', { name: 'Travar avanço automático' }).click();
  await expect(admin.getByRole('button', { name: 'Destravar avanço automático' })).toBeVisible();
  await admin.getByRole('button', { name: /^Pronto/ }).click({ timeout: 180_000 });
  await amigo.getByRole('button', { name: /^Pronto/ }).click({ timeout: 180_000 });
  await expect(amigo.getByRole('button', { name: /Pronto.*2\/2/ })).toBeVisible();
  await expect(turno(admin)).toHaveText(/turno 1/);
  // admin força
  await admin.getByRole('button', { name: 'Forçar avanço' }).click();
  await expect(turno(admin)).toHaveText(/turno 2/);
  await expect(turno(amigo)).toHaveText(/turno 2/);

  // chat
  await amigo.getByLabel('Mensagem').fill('Vai cair, Mengão!');
  await amigo.getByRole('button', { name: 'Enviar' }).click();
  await expect(admin.getByText('Vai cair, Mengão!')).toBeVisible();

  // mundos sincronizados: ambos no mesmo dia e sem alerta de divergência
  await expect(admin.getByText(/divergên|dessincron/i)).toHaveCount(0);
  await expect(amigo.getByText(/divergên|dessincron/i)).toHaveCount(0);

  // backup do admin e restauração numa liga nova (mesmo mundo, mesmo turno, mesmos times)
  const [download] = await Promise.all([admin.waitForEvent('download'), admin.getByRole('button', { name: 'Baixar backup' }).click()]);
  const arquivo = await download.path();
  await admin.getByRole('button', { name: 'Sair para a lista de ligas' }).click();
  await admin.getByLabel('Arquivo de backup da liga').setInputFiles(arquivo);
  await admin.waitForURL(/#\/jogo/, { timeout: 180_000 });
  await admin.goto('/#/liga');
  await expect(admin.getByText('Liga E2E (restaurada)')).toBeVisible();
  await expect(turno(admin)).toHaveText(/turno 2/);
  await expect(admin.getByText('palmeiras')).toBeVisible();
});
