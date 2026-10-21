// Exploração manual do fluxo solo com capturas de tela (não é teste automatizado).
import { chromium } from '@playwright/test';

const URL = process.env.URL ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'e2e/capturas';
const mobile = process.argv[3] === 'mobile';
const browser = await chromium.launch();
const page = await browser.newPage(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } });
const erros = [];
page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && erros.push('console: ' + m.text()));
const shot = (n) => page.screenshot({ path: `${OUT}/${mobile ? 'm-' : ''}${n}.png`, fullPage: false });

await page.goto(URL);
await shot('01-inicio');
await page.getByText('Novo jogo solo').click();
await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Teste');
await page.getByText('Flamengo', { exact: true }).first().waitFor({ timeout: 120000 });
await shot('02-novo');
await page.getByText('Flamengo', { exact: true }).first().click();
await page.getByRole('button', { name: /Brasil/ }).first().click();
await page.getByRole('button', { name: 'Começar carreira' }).click();
await page.waitForURL(/#\/jogo/, { timeout: 120000 });
await page.waitForTimeout(1500);
await shot('03-painel');
for (let i = 0; i < 3; i++) {
  const jogo = page.getByRole('button', { name: /Jogo hoje/ });
  if (await jogo.isVisible().catch(() => false)) break;
  await page.getByRole('button', { name: /Avançar/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click({ timeout: 120000 });
  await page.waitForTimeout(500);
}
await shot('04-painel-depois');
await page.goto(URL + '/#/tatica');
await page.waitForTimeout(1500);
await shot('05-tatica');
await page.goto(URL + '/#/elenco');
await page.waitForTimeout(1500);
await shot('06-elenco');
await page.goto(URL + '/#/competicoes');
await page.waitForTimeout(1000);
await shot('07-competicoes');
await page.goto(URL + '/#/jogo');
await page.waitForTimeout(800);
const jogo = page.getByRole('button', { name: /Jogo hoje/ });
if (await jogo.isVisible().catch(() => false)) {
  await jogo.click();
  await page.waitForTimeout(1000);
  await shot('08-pre-jogo');
  await page.getByRole('button', { name: /Jogar ao vivo/ }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '4x' }).click();
  await page.waitForTimeout(6000);
  await shot('09-ao-vivo');
  await page.getByRole('button', { name: /Ir para o fim/ }).click();
  await page.waitForTimeout(8000);
  await shot('10-fim');
}
console.log('ERROS:', erros.length ? erros.join('\n') : 'nenhum');
await browser.close();
