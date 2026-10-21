import { test, expect } from '@playwright/test';
import { escolherTime, novoTreinador, temSupabase } from './liga-comum';

test.skip(!temSupabase, 'Supabase não configurado');

test('lobby: liga pública com senha, entrada pelo lobby e avanço automático do admin', async ({ browser }) => {
  const nomeLiga = `Lobby E2E ${Date.now().toString(36)}`;
  const admin = await novoTreinador(browser, 'Admin Lobby');
  await admin.getByRole('button', { name: 'Nova liga' }).click();
  await admin.getByLabel('Nome da liga').fill(nomeLiga);
  await admin.getByLabel('Senha da liga').fill('segredo1');
  await admin.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await escolherTime(admin, 'Flamengo');

  // admin liga o avanço automático (a cada 2 horas) no painel da liga
  await admin.goto('/#/liga');
  await expect(admin.getByText('🔒 no lobby, com senha')).toBeVisible();
  await admin.getByRole('radio', { name: 'A cada…' }).click();
  await admin.getByRole('button', { name: '2 horas', exact: true }).click();
  await admin.getByRole('button', { name: 'Salvar configuração' }).click();
  await expect(admin.getByText(/avanço automático: a cada 2 h · próximo (hoje|amanhã) às/)).toBeVisible();

  // outro usuário acha a liga no lobby: senha errada é recusada, a certa entra
  const amigo = await novoTreinador(browser, 'Amigo Lobby');
  await amigo.getByLabel('Buscar no lobby').fill(nomeLiga);
  const linha = amigo.locator('li', { hasText: nomeLiga });
  await expect(linha).toContainText('1/8 treinadores');
  await expect(linha).toContainText('avanço a cada 2 h');
  await linha.getByRole('button', { name: 'Entrar' }).click();
  const dialogo = amigo.getByRole('dialog');
  await dialogo.getByLabel('Senha da liga').fill('errada');
  await dialogo.getByRole('button', { name: 'Entrar na liga' }).click();
  await expect(dialogo.getByText('Senha incorreta.')).toBeVisible();
  await dialogo.getByLabel('Senha da liga').fill('segredo1');
  await dialogo.getByRole('button', { name: 'Entrar na liga' }).click();
  await escolherTime(amigo, 'Palmeiras');
  await amigo.goto('/#/liga');
  await expect(amigo.getByText('palmeiras').first()).toBeVisible();
  await expect(admin.getByText('palmeiras').first()).toBeVisible();

  // horários fixos e liga fechada: some do lobby
  await admin.getByRole('radio', { name: 'Em horários fixos' }).click();
  await admin.getByRole('button', { name: '13h', exact: true }).click();
  await admin.getByRole('button', { name: '14h', exact: true }).click();
  await admin.getByText('Aparecer no lobby (liga aberta)').click();
  await admin.getByRole('button', { name: 'Salvar configuração' }).click();
  await expect(admin.getByText(/avanço automático: às 13:00 e 14:00 · próximo/)).toBeVisible();
  await expect(admin.getByText('privada (só convite)')).toBeVisible();
  await amigo.goto('/#/ligas');
  await amigo.getByLabel('Buscar no lobby').fill(nomeLiga);
  await expect(amigo.locator('li', { hasText: nomeLiga })).toHaveCount(0);
  // ...mas continua em "Minhas ligas"
  await expect(amigo.getByText(nomeLiga).first()).toBeVisible();
});
