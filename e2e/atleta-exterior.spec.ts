import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

/** Save gerado pelo motor: atleta recém-vendido ao General Caballero (Paraguai), a 6 dias do primeiro jogo da liga. */
const SAVE = join(import.meta.dirname, '.saves', 'atleta-exterior.json.gz');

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
