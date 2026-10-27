import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

/** Save gerado pelo motor: atleta recém-vendido ao General Caballero (Paraguai), a 6 dias do primeiro jogo da liga. */
const SAVE = join(import.meta.dirname, '.saves', 'atleta-exterior.json.gz');
/** Save gerado pelo motor: atleta de overall ~74 no Avaí pedindo para ser negociado, em 01/jan (nenhuma proposta ainda). */
const SAVE_PROPOSTA = join(import.meta.dirname, '.saves', 'atleta-proposta.json.gz');

test('carreira de jogador: proposta do exterior chega sozinha, o atleta aceita pela tela e passa a jogar a liga', async ({ page }) => {
  test.setTimeout(900_000);
  if (!existsSync(SAVE_PROPOSTA)) execFileSync('npx', ['tsx', 'scripts/save-atleta-exterior.ts', SAVE_PROPOSTA, '--proposta'], { stdio: 'inherit', shell: true });
  const estrangeiros: string[] = JSON.parse(readFileSync(SAVE_PROPOSTA.replace(/\.json\.gz$/, '.clubes.json'), 'utf8'));
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));

  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(SAVE_PROPOSTA);
  await page.getByRole('button', { name: /Continuar carreira/ }).click({ timeout: 60_000 });
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await expect(page.getByRole('heading', { name: 'Craque' })).toBeVisible({ timeout: 60_000 });

  const simular = page.getByRole('button', { name: 'Simular rápido' });
  const parado = async () => {
    await expect(page.getByRole('button', { name: /Parar/ })).toHaveCount(0, { timeout: 120_000 });
    await expect(simular.or(page.locator('header button:enabled', { hasText: '+1 dia' })).first()).toBeVisible({ timeout: 120_000 });
  };
  const jogarPartida = async () => {
    await simular.click();
    await expect(page.getByRole('dialog').getByText('Fim de jogo')).toBeVisible({ timeout: 120_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click();
  };
  // avança dia a dia (jogando os jogos do dia) até um clube estrangeiro aparecer nas propostas
  let novoClube = '';
  for (let i = 0; i < 120 && !novoClube; i++) {
    const cartoes = page.locator('div').filter({ has: page.getByRole('button', { name: 'Aceitar', exact: true }) }).filter({ hasText: 'Transferência' });
    for (let k = 0; k < (await cartoes.count()) && !novoClube; k++) {
      const texto = (await cartoes.nth(k).innerText()).split('\n')[0];
      const clube = estrangeiros.find((c) => texto.includes(c));
      if (clube) {
        novoClube = clube;
        await cartoes.nth(k).getByRole('button', { name: 'Aceitar', exact: true }).click();
      }
    }
    if (novoClube) break;
    // espera o avanço anterior terminar ("■ Parar" some); em dia de jogo o "+1 dia" fica desativado e aparece o "Simular rápido"
    await parado();
    if (i % 5 === 0) console.log('dia do jogo:', (await page.locator('header').first().innerText().catch(() => '')).split('\n')[0]);
    if (await simular.isVisible()) await jogarPartida();
    else await page.locator('header button:enabled', { hasText: '+1 dia' }).click();
    await page.waitForTimeout(150);
  }
  expect(novoClube, 'nenhuma proposta do exterior chegou em ~4 meses').not.toBe('');
  await page.screenshot({ path: 'e2e/capturas/prop-aceita.png' });

  // depois da transferência (agora ou na janela), joga pelo clube novo
  let jogos = 0;
  const avancar = page.locator('header button:enabled', { hasText: 'Próxima partida' });
  for (let i = 0; i < 60 && jogos < 2; i++) {
    await parado();
    if (await simular.isVisible()) {
      if (await page.getByText(novoClube).first().isVisible().catch(() => false)) jogos++;
      await jogarPartida();
    } else await avancar.click();
    await page.waitForTimeout(300);
  }
  await page.goto('/#/atleta');
  await expect(page.getByText('Contrato').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('body')).toContainText(novoClube);
  await page.screenshot({ path: 'e2e/capturas/prop-ficha.png', fullPage: true });
  expect(jogos, `jogos pelo ${novoClube}`).toBeGreaterThan(0);
  expect(erros, erros.join('\n')).toEqual([]);
});

test('carreira de jogador no exterior: importa o save, joga a liga paraguaia e o jogo entra na carreira', async ({ page }) => {
  if (!existsSync(SAVE)) execFileSync('npx', ['tsx', 'scripts/save-atleta-exterior.ts', SAVE], { stdio: 'inherit', shell: true });
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));

  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(SAVE);
  await page.getByRole('button', { name: /Continuar carreira/ }).click({ timeout: 60_000 });
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await expect(page.getByRole('heading', { name: 'Exterior' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('General Caballero').first()).toBeVisible();

  // calendário do clube novo tem a liga paraguaia
  await page.goto('/#/calendario');
  await expect(page.getByText('Paraguaio').first()).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: 'e2e/capturas/ext-calendario.png', fullPage: true });

  // avança até o jogo e simula
  await page.goto('/#/jogo');
  const simular = page.getByRole('button', { name: 'Simular rápido' });
  for (let i = 0; i < 6 && !(await simular.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: /Avançar até a próxima partida/ }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 120_000 });
  }
  await expect(page.getByText('Hoje tem jogo')).toBeVisible();
  await page.screenshot({ path: 'e2e/capturas/ext-dia-de-jogo.png' });
  await simular.click();
  await expect(page.getByRole('dialog').getByText('Fim de jogo')).toBeVisible({ timeout: 120_000 });
  await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click();

  // o jogo da liga aparece na ficha do atleta
  await page.goto('/#/atleta');
  await expect(page.getByText('Paraguaio').first()).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: 'e2e/capturas/ext-ficha.png', fullPage: true });
  expect(erros, erros.join('\n')).toEqual([]);
});
