import { test } from '@playwright/test';

/**
 * Medição de desempenho (rede e tempos das ações principais). Opcional:
 *   PERF=1 URL=https://pranchetafc.vercel.app npx playwright test e2e/desempenho.spec.ts
 * LENTO=1 simula um celular intermediário (CPU 4× mais lenta e 4G).
 */
test.skip(!process.env.PERF, 'medição opcional: defina PERF=1');

test('desempenho', async ({ page, context }) => {
  test.setTimeout(300_000);
  const cdp = await context.newCDPSession(page);
  // celular intermediário: CPU 4x mais lenta e 4G
  if (process.env.LENTO) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  }
  const t = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
  let t0 = Date.now();
  await page.goto('/', { waitUntil: 'load' });
  await page.getByText('Novo jogo solo').waitFor();
  const inicio = Date.now() - t0;
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return { ttfb: Math.round(n.responseStart), dom: Math.round(n.domContentLoadedEventEnd), fcp: Math.round(fcp?.startTime ?? 0) };
  });
  const recursos = () => page.evaluate(() => (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => ({ url: r.name.replace(/^https?:\/\/[^/]+/, '').slice(0, 70), kb: Math.round(r.transferSize / 1024), dec: Math.round(r.decodedBodySize / 1024), dur: Math.round(r.duration) })));
  const ini = await recursos();
  const bytesInicio = ini.reduce((a, r) => a + r.kb, 0);
  const topInicio = [...ini].sort((a, b) => b.kb - a.kb).slice(0, 6).map((r) => `${r.kb}KB (${r.dec}KB) ${r.dur}ms ${r.url}`);
  // a pessoa lê a tela inicial por alguns segundos (o jogo adianta o novo mundo nesse tempo)
  await page.waitForTimeout(4000);

  t0 = Date.now();
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').waitFor();
  const telaNovo = Date.now() - t0;
  t0 = Date.now();
  await page.getByText('Flamengo', { exact: true }).first().waitFor({ timeout: 120_000 });
  const listaClubes = Date.now() - t0;
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Perf');
  await page.getByText('Flamengo', { exact: true }).first().click();
  t0 = Date.now();
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 180_000 });
  await page.getByRole('region', { name: 'Cartão do dia' }).waitFor({ timeout: 120_000 });
  const comecar = Date.now() - t0;
  const todos = await recursos();
  const novos = todos.slice(ini.length);
  const bytesJogo = novos.reduce((a, r) => a + r.kb, 0);
  const topJogo = [...novos].sort((a, b) => b.kb - a.kb).slice(0, 8).map((r) => `${r.kb}KB (${r.dec}KB) ${r.dur}ms ${r.url}`);

  t0 = Date.now();
  await page.getByRole('button', { name: 'Avançar 1 dia' }).click();
  await page.getByRole('button', { name: 'Avançar 1 dia' }).waitFor({ state: 'visible', timeout: 120_000 });
  await page.waitForFunction(() => !document.body.innerText.includes('Avançando 1 dia'), null, { timeout: 120_000 });
  const umDia = Date.now() - t0;

  t0 = Date.now();
  await page.goto('/#/jogo');
  await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
  await page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).waitFor({ timeout: 180_000 });
  const proxima = Date.now() - t0;
  const telas: Record<string, number> = {};
  for (const r of ['elenco', 'tatica', 'mercado', 'competicoes', 'clube']) {
    t0 = Date.now();
    await page.goto(`/#/${r}`);
    await page.locator('main h1, main .cartao').first().waitFor({ timeout: 60_000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    telas[r] = Date.now() - t0;
  }
  console.log(JSON.stringify({ inicio: t(inicio), nav, bytesInicioKB: bytesInicio, topInicio, telaNovo: t(telaNovo), listaClubes: t(listaClubes), comecar: t(comecar), bytesJogoKB: bytesJogo, topJogo, umDia: t(umDia), proxima: t(proxima), telas: Object.fromEntries(Object.entries(telas).map(([k, v]) => [k, t(v)])) }, null, 1));
});
