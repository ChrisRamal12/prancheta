// Confere se os escudos da API-Football carregam (aba Série A e Exterior do novo jogo).
import { chromium } from '@playwright/test';
const URL = process.env.URL ?? 'http://localhost:5180';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
await page.goto(URL + '/#/novo');
await page.getByRole('button', { name: 'Exterior' }).waitFor({ timeout: 180000 });
const contar = () =>
  page.$$eval('img', (imgs) => {
    const api = imgs.filter((i) => /api-sports\.io\/football\/teams|\/img\/af\/teams/.test(i.currentSrc));
    return { api: api.length, carregadas: api.filter((i) => i.complete && i.naturalWidth > 0).length, wiki: imgs.filter((i) => i.currentSrc.includes('wikimedia')).length, svg: imgs.filter((i) => i.currentSrc.startsWith('data:')).length };
  });
for (const aba of ['Série A', 'Série D', 'Exterior']) {
  await page.getByRole('button', { name: aba, exact: true }).click();
  await page.waitForTimeout(4000);
  console.log(aba, JSON.stringify(await contar()));
  await page.screenshot({ path: `e2e/capturas/esc-${aba.replace(' ', '')}.png` });
}
await browser.close();
