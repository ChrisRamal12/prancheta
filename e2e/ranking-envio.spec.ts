import { test, expect } from '@playwright/test';

/**
 * Envio dos pontos para o ranking, de ponta a ponta no navegador (servidor simulado): quem joga com a conta logada
 * precisa ver os jogos chegarem ao ranking logo depois de jogar, sem esperar o intervalo do resumo da carreira.
 */
const REF = (process.env.VITE_SUPABASE_URL ?? 'https://pdwtgwezdmsjkvntdxnz.supabase.co').replace(/^https:\/\/([^.]+)\..*$/, '$1');
const UID = '0e2e0e2e-0000-4000-8000-00000000b001';

function sessao() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.assinatura`;
  return { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ranking@e2e.test', user_metadata: { nome: 'Técnico Ranking' }, app_metadata: {}, created_at: new Date().toISOString() } };
}

interface Lancamento {
  id: string;
  ano: number;
  dia: number;
  comp: string;
  adv: string;
  gp: number;
  gc: number;
  r: 'V' | 'E' | 'D' | 'T';
  pts: number;
}

test('jogos da carreira chegam ao ranking logo depois de jogar (sem esperar 5 minutos)', async ({ page }) => {
  test.setTimeout(400_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  const resumos: unknown[] = [];
  const lotes: Lancamento[][] = [];
  await page.addInitScript(
    ([chave, s]) => {
      localStorage.setItem(chave as string, s as string);
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
      // navegador de teste não reporta para o servidor, salvo com esta chave (a do próprio teste da telemetria)
      localStorage.setItem('prancheta-e2e-telemetria', '1');
    },
    [`sb-${REF}-auth-token`, JSON.stringify(sessao())],
  );
  const vistos = new Set<string>();
  await page.route('**/rest/v1/rpc/*', async (r) => {
    const nome = r.request().url().split('/rpc/')[1].split('?')[0];
    const a = (r.request().postDataJSON() ?? {}) as Record<string, unknown>;
    if (nome === 'reportar_solo') {
      resumos.push(a.p_dados);
      return r.fulfill({ json: null });
    }
    if (nome === 'reportar_jogos') {
      const jogos = a.p_jogos as Lancamento[];
      lotes.push(jogos);
      // o servidor ignora repetidos: devolve só quantos entraram
      const novos = jogos.filter((j) => !vistos.has(j.id));
      novos.forEach((j) => vistos.add(j.id));
      return r.fulfill({ json: novos.length });
    }
    return r.fulfill({ json: null });
  });

  await page.goto('/');
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Ranking');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  // o primeiro resumo sai logo ao criar a carreira (ainda sem jogos)
  await expect.poll(() => resumos.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(lotes.length).toBe(0);

  // joga: um dia de cada vez até o dia do jogo e simula (tudo em poucos segundos, bem antes de 5 minutos)
  for (let i = 0; i < 40 && !(await page.getByRole('button', { name: 'Simular rápido' }).isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar 1 dia' }).click();
    await page.waitForTimeout(900);
  }
  await page.getByRole('button', { name: 'Simular rápido' }).click();
  // o resultado aparece com "Continuar"; o jogo salva e o dia seguinte também
  await page.getByRole('button', { name: 'Continuar' }).first().click({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.goto('/#/jogo');
  await page.getByRole('button', { name: 'Avançar 1 dia' }).click();

  // os lançamentos do jogo chegam ao servidor sem esperar o intervalo do resumo
  await expect.poll(() => lotes.flat().filter((l) => l.r !== 'T').length, { timeout: 60_000, message: 'nenhum jogo foi enviado ao ranking' }).toBeGreaterThan(0);
  const jogos = lotes.flat().filter((l) => l.r !== 'T');
  for (const j of jogos) {
    expect(['V', 'E', 'D']).toContain(j.r);
    expect(j.pts).toBeGreaterThanOrEqual(0);
    expect(j.pts).toBeLessThanOrEqual(8);
    expect(typeof j.id).toBe('string');
  }
  expect(erros, erros.join('\n')).toEqual([]);
});
