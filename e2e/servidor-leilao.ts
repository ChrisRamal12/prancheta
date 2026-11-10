// Servidor local do leilão para os testes: o mesmo núcleo da função `leilao` do Supabase, com as salas em memória.
//   npx tsx e2e/servidor-leilao.ts [porta]
import { createServer } from 'node:http';
import { armazemMemoria, tratar } from '../supabase/functions/leilao/nucleo';

const porta = Number(process.argv[2] ?? 5299);
const armazem = armazemMemoria();
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(200, CORS).end('ok');
    return;
  }
  let corpo = '';
  for await (const parte of req) corpo += parte;
  try {
    const r = await tratar(JSON.parse(corpo || '{}'), armazem, () => Date.now());
    res.writeHead(r.status, { ...CORS, 'Content-Type': 'application/json' }).end(JSON.stringify(r.corpo));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { ...CORS, 'Content-Type': 'application/json' }).end(JSON.stringify({ erro: 'Falha no servidor do leilão.' }));
  }
}).listen(porta, () => console.log(`servidor do leilão em http://localhost:${porta}`));
