import { test, expect, type Page } from '@playwright/test';
import { escolherTime, novoTreinador, temSupabase, turno } from './liga-comum';

/**
 * Liga entre amigos: partida ao vivo entre dois técnicos da mesma liga, cada um no seu aparelho (Supabase Realtime
 * de verdade). Os dois clubes jogam o mesmo estadual; o admin vai forçando a rodada até o dia do confronto, e então
 * os dois abrem a partida, jogam em lockstep e a liga registra o jogo para o turno oficial.
 */
test.skip(!temSupabase, 'Supabase não configurado');

/** Está no dia do confronto direto? (o card do painel mostra o botão só quando o adversário também é humano) */
async function noDuelo(p: Page): Promise<boolean> {
  await p.goto('/#/jogo');
  // isVisible() não espera a tela carregar: waitFor espera um pouco e só então desiste
  return p
    .getByRole('button', { name: /Jogar ao vivo com o amigo/ })
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(
      () => true,
      () => false,
    );
}

test('liga: dois técnicos jogam a mesma partida ao vivo e a rodada registra o jogo', async ({ browser }) => {
  test.setTimeout(1_500_000);
  const admin = await novoTreinador(browser, 'Admin Ao Vivo');
  await admin.getByRole('button', { name: 'Nova liga' }).click();
  await admin.getByLabel('Nome da liga').fill('Liga Ao Vivo E2E');
  await admin.getByRole('checkbox', { name: 'Aparecer no lobby (qualquer um pode achar e entrar)' }).uncheck();
  await admin.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await escolherTime(admin, 'Flamengo');
  await admin.goto('/#/liga');
  const codigo = (await admin.locator('code').first().textContent())!.trim();

  const amigo = await novoTreinador(browser, 'Amigo Ao Vivo');
  await amigo.getByPlaceholder('Ex.: 3F9A1C2B').fill(codigo);
  await amigo.getByRole('button', { name: 'Entrar na liga' }).click();
  await escolherTime(amigo, 'Vasco da Gama');
  await amigo.goto('/#/liga');

  // avança a liga (o admin força) até um dia em que Flamengo e Vasco se enfrentam (o calendário depende da semente da liga)
  let achou = false;
  for (let i = 0; i < 40 && !achou; i++) {
    await admin.goto('/#/liga');
    const antes = await turno(admin).textContent();
    await admin.getByRole('button', { name: 'Forçar avanço' }).click({ timeout: 120_000 });
    await expect(turno(admin)).not.toHaveText(antes ?? '', { timeout: 180_000 });
    if (await noDuelo(admin)) {
      // o amigo recebe o mesmo turno um instante depois: espera o botão aparecer no painel dele
      await amigo.goto('/#/jogo');
      achou = await amigo
        .getByRole('button', { name: /Jogar ao vivo com o amigo/ })
        .waitFor({ state: 'visible', timeout: 90_000 })
        .then(
          () => true,
          () => false,
        );
    }
  }
  expect(achou, 'Flamengo e Vasco não se enfrentaram nas rodadas simuladas').toBe(true);

  // os dois abrem a partida ao vivo
  await admin.getByRole('button', { name: /Jogar ao vivo com o amigo/ }).click();
  await expect(admin.getByText(/Esperando o técnico|entrou\. Começando/)).toBeVisible({ timeout: 30_000 });
  await amigo.getByRole('button', { name: /Jogar ao vivo com o amigo/ }).click();

  // os dois chegam ao fim do jogo (fechando o intervalo, se aparecer)
  const fim = (p: Page) => p.getByText('Sua partida foi registrada na liga');
  for (let i = 0; i < 900 && !((await fim(admin).isVisible().catch(() => false)) && (await fim(amigo).isVisible().catch(() => false))); i++) {
    for (const p of [admin, amigo]) {
      const intervalo = p.getByRole('button', { name: /Começar o 2º tempo/ });
      if (await intervalo.isVisible().catch(() => false)) await intervalo.click().catch(() => {});
    }
    await admin.waitForTimeout(700);
  }
  await expect(fim(admin)).toBeVisible();
  await expect(fim(amigo)).toBeVisible();

  // a rodada avança com o jogo registrado pelos dois: o resultado oficial é o mesmo nos dois aparelhos
  await admin.goto('/#/liga');
  const antes = await turno(admin).textContent();
  await admin.getByRole('button', { name: 'Forçar avanço' }).click({ timeout: 120_000 });
  await expect(turno(admin)).not.toHaveText(antes ?? '', { timeout: 180_000 });
  await expect(admin.getByText(/divergên|dessincron/i)).toHaveCount(0);
  await expect(amigo.getByText(/divergên|dessincron/i)).toHaveCount(0);
  await admin.goto('/#/liga');
  await expect(admin.getByText('Confronto direto entre amigos')).toBeVisible();
  await expect(admin.getByText(/Gols: \d+ × \d+/)).toBeVisible({ timeout: 60_000 });
  await amigo.goto('/#/liga');
  await expect(amigo.getByText(/Gols: \d+ × \d+/)).toBeVisible({ timeout: 60_000 });
  const golsAdmin = await admin.getByText(/Gols: \d+ × \d+/).first().textContent();
  const golsAmigo = await amigo.getByText(/Gols: \d+ × \d+/).first().textContent();
  expect(golsAmigo).toBe(golsAdmin);
});
