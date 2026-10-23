import { test, expect } from '@playwright/test';
import { escolherTime, novoTreinador, temSupabase } from './liga-comum';

/**
 * Admin geral e exclusão de ligas. A parte do admin geral precisa de uma conta com permissão
 * (tabela super_admins): ADMIN_EMAIL e ADMIN_SENHA no ambiente — nunca no repositório.
 */
test.skip(!temSupabase, 'Supabase não configurado');

test('admin da liga apaga a própria liga; quem não é admin geral não vê o painel', async ({ browser }) => {
  const nomeLiga = `Apagar E2E ${Date.now().toString(36)}`;
  const p = await novoTreinador(browser, 'Dono E2E');
  await p.getByRole('button', { name: 'Nova liga' }).click();
  await p.getByLabel('Nome da liga').fill(nomeLiga);
  await p.getByRole('checkbox', { name: 'Aparecer no lobby (qualquer um pode achar e entrar)' }).uncheck();
  await p.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await escolherTime(p, 'Flamengo');
  await p.goto('/#/liga');
  await p.getByRole('button', { name: 'Apagar liga' }).click();
  await p.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await p.waitForURL(/#\/ligas/);
  await expect(p.getByText(nomeLiga)).toHaveCount(0);
  // painel do dono do jogo é fechado para contas comuns
  await p.goto('/#/admin-geral');
  await expect(p.getByText('Entre com a conta do administrador do jogo')).toBeVisible();
});

test('admin geral: online, usuários, ficha com ligas e redefinir senha', async ({ page, browser }) => {
  test.skip(!process.env.ADMIN_EMAIL || !process.env.ADMIN_SENHA, 'defina ADMIN_EMAIL e ADMIN_SENHA');
  // um treinador com liga, para aparecer no painel
  const nomeLiga = `Admin E2E ${Date.now().toString(36)}`;
  const t = await novoTreinador(browser, 'Treinador Painel');
  await t.evaluate(() => localStorage.setItem('prancheta-e2e-telemetria', '1')); // precisa aparecer online
  await t.getByRole('button', { name: 'Nova liga' }).click();
  await t.getByLabel('Nome da liga').fill(nomeLiga);
  await t.getByRole('checkbox', { name: 'Aparecer no lobby (qualquer um pode achar e entrar)' }).uncheck();
  await t.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await escolherTime(t, 'Palmeiras');

  // e uma carreira solo (sem conta): o resumo vai para o painel ao salvar
  const tecnicoSolo = `Solo ${Date.now().toString(36)}`;
  const solo = await (await browser.newContext()).newPage();
  // testes não mandam resumo ao painel; este liga de propósito
  await solo.addInitScript(() => localStorage.setItem('prancheta-e2e-telemetria', '1'));
  await solo.goto('/');
  await solo.getByText('Novo jogo solo').click();
  await solo.getByPlaceholder('Ex.: Professor Pardal').fill(tecnicoSolo);
  await solo.getByText('Grêmio', { exact: true }).first().click({ timeout: 120_000 });
  await solo.getByRole('button', { name: 'Começar carreira' }).click();
  await solo.waitForURL(/#\/jogo/, { timeout: 120_000 });

  await page.goto('/#/ligas');
  await page.getByLabel('E-mail').fill(process.env.ADMIN_EMAIL!);
  await page.getByLabel('Senha').fill(process.env.ADMIN_SENHA!);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.getByRole('button', { name: 'Admin geral' }).click();
  await expect(page.getByRole('heading', { name: 'Admin geral' })).toBeVisible();
  await expect(page.getByText('Online agora')).toBeVisible();
  // o treinador acabou de entrar: aparece online, com a liga e o time
  await page.getByLabel('mostrar contas de teste').check();
  await page.getByRole('tab', { name: /Ligas/ }).click();
  await page.getByLabel('Buscar').fill(nomeLiga);
  const liga = page.locator('li', { hasText: nomeLiga }).first();
  await expect(liga).toContainText('Treinador Painel');
  await expect(liga).toContainText('Palmeiras');
  await expect(liga).toContainText('01/jan/2026');
  await page.getByRole('button', { name: 'online', exact: true }).click();
  await expect(liga).toBeVisible({ timeout: 90_000 });
  // carreira solo listada com técnico, clube e data
  await page.getByRole('tab', { name: /Carreiras solo/ }).click();
  await page.getByLabel('Buscar').fill(tecnicoSolo);
  const carreira = page.locator('li', { hasText: tecnicoSolo }).first();
  await expect(carreira).toContainText('Grêmio', { timeout: 30_000 });
  await expect(carreira).toContainText('01/jan/2026');
  // ficha do usuário e senha temporária
  await page.getByRole('tab', { name: /Usuários/ }).click();
  await page.getByLabel('Buscar').fill('Treinador Painel');
  await page.getByRole('button', { name: /Treinador Painel/ }).first().click();
  const ficha = page.getByRole('dialog');
  await expect(ficha.getByText(nomeLiga)).toBeVisible();
  await ficha.getByRole('button', { name: 'Redefinir senha' }).click();
  await expect(ficha.getByText(/Nova senha:/)).toBeVisible();
  await page.keyboard.press('Escape');
  // apaga a liga pelo painel
  await page.getByRole('tab', { name: /Ligas/ }).click();
  await page.getByRole('button', { name: 'todas', exact: true }).click();
  await page.getByLabel('Buscar').fill(nomeLiga);
  await page.locator('li', { hasText: nomeLiga }).first().getByRole('button', { name: 'Apagar' }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(page.locator('li', { hasText: nomeLiga })).toHaveCount(0, { timeout: 30_000 });
});
