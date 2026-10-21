import { test, expect, type Page } from '@playwright/test';
import { escolherTime, novoTreinador, temSupabase } from './liga-comum';

/**
 * SPEC §15 de ponta a ponta: 2 contas novas, mesma liga, clubes diferentes, e a temporada 2026 inteira
 * avançada pela maioria ("Pronto" dos dois) até a virada para 2027. Demora (~1 h); só roda com TEMPORADA=1:
 *   URL=https://prancheta-kappa.vercel.app TEMPORADA=1 npx playwright test e2e/temporada-liga.spec.ts
 */
test.skip(!temSupabase || !process.env.TEMPORADA, 'temporada completa: defina TEMPORADA=1 (e Supabase)');

const data = (p: Page) => p.locator('header a.chip[href="#/calendario"]').first();
const pronto = (p: Page) => p.getByRole('button', { name: /^Pronto \d+\/\d+$/ });

test('liga com 2 contas joga a temporada 2026 completa', async ({ browser }) => {
  test.setTimeout(4 * 60 * 60_000);
  const admin = await novoTreinador(browser, 'Admin Temporada');
  await admin.getByRole('button', { name: 'Nova liga' }).click();
  await admin.getByLabel('Nome da liga').fill('Temporada E2E');
  await admin.getByRole('checkbox', { name: 'Aparecer no lobby (qualquer um pode achar e entrar)' }).uncheck(); // teste: liga privada, fora do lobby
  await admin.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await escolherTime(admin, 'Flamengo');
  await admin.goto('/#/liga');
  const codigo = (await admin.locator('code').first().textContent())!.trim();
  const amigo = await novoTreinador(browser, 'Amigo Temporada');
  await amigo.getByPlaceholder('Ex.: 3F9A1C2B').fill(codigo);
  await amigo.getByRole('button', { name: 'Entrar na liga' }).click();
  await escolherTime(amigo, 'Palmeiras');
  await admin.goto('/#/jogo');
  await amigo.goto('/#/jogo');

  let turnos = 0;
  let ultima = '';
  const inicio = Date.now();
  while (!/2027/.test(ultima)) {
    const antes = (await data(admin).textContent()) ?? '';
    // os dois marcam "Pronto": maioria → o turno avança nos dois navegadores
    await pronto(admin).click({ timeout: 300_000 });
    await pronto(amigo).click({ timeout: 300_000 });
    await expect(data(admin)).not.toHaveText(antes, { timeout: 300_000 });
    await expect(data(amigo)).not.toHaveText(antes, { timeout: 300_000 });
    ultima = (await data(admin).textContent()) ?? '';
    // os dois mundos no mesmo dia (lockstep)
    await expect(data(amigo)).toHaveText(ultima, { timeout: 300_000 });
    turnos++;
    if (turnos % 10 === 0) console.log(`turno ${turnos}: ${ultima} (${Math.round((Date.now() - inicio) / 60_000)} min)`);
    expect(turnos).toBeLessThan(200);
  }
  console.log(`temporada concluída em ${turnos} turnos: ${ultima}`);

  // mundos sincronizados e a temporada 2026 registrada (campeões) nos dois
  for (const p of [admin, amigo]) {
    await p.goto('/#/liga');
    await expect(p.getByText(/divergên|dessincron/i)).toHaveCount(0);
    await p.goto('/#/historico');
    await expect(p.getByText('2026').first()).toBeVisible();
  }
  const campAdmin = await admin.locator('main').innerText();
  const campAmigo = await amigo.locator('main').innerText();
  expect(campAdmin).toBe(campAmigo);
});
