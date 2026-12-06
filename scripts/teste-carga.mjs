/**
 * Teste de carga — RNF02 (API responde em até 500 ms em 95% das requisições) e
 * RNF03 (300 usuários simultâneos sem erro).
 *
 * Uso: node scripts/teste-carga.mjs [url-base] [segundos]
 *   ex.: node scripts/teste-carga.mjs http://localhost:3333 20
 *
 * Simula o pico do intervalo: 300 conexões simultâneas abrindo o cardápio e
 * consultando horários e o próprio pedido (rotas mais acessadas pelo cliente).
 */
import autocannon from 'autocannon';

const base = process.argv[2] ?? 'http://localhost:3333';
const duracao = Number(process.argv[3] ?? 20);
const USUARIOS = 300;

const login = await fetch(`${base}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'aluno@sempreceub.com', senha: 'cantina123' }),
}).then((r) => r.json());
if (!login.token) throw new Error('Rode o seed antes (npm run db:seed): login do aluno falhou');

const rotas = [
  { method: 'GET', path: '/api/cardapio' },
  { method: 'GET', path: '/api/horarios-disponiveis' },
  { method: 'GET', path: '/api/pedidos/meus' },
];

async function rodar(nome, opcoes) {
  const r = await autocannon({ url: base, connections: USUARIOS, duration: duracao, headers: { authorization: `Bearer ${login.token}` }, requests: rotas, ...opcoes });
  const erros = r.errors + r.timeouts + r.non2xx;
  console.log(`\n${nome}`);
  console.table({
    'Requisições': r.requests.total,
    'Requisições/s (média)': Math.round(r.requests.average),
    'Latência p50 (ms)': r.latency.p50,
    'Latência p90 (ms)': r.latency.p90,
    'Latência p97,5 (ms)': r.latency.p97_5,
    'Latência p99 (ms)': r.latency.p99,
    'Erros / timeouts / não-2xx': `${r.errors} / ${r.timeouts} / ${r.non2xx}`,
  });
  return { p97: r.latency.p97_5, erros };
}

console.log(`Teste de carga — ${USUARIOS} usuários simultâneos por ${duracao}s em ${base}`);

// 1) Cenário do RNF: 300 usuários conectados, cada um fazendo 1 requisição por segundo
//    (bem mais intenso que um aluno real, que navega com pausas de vários segundos).
const pico = await rodar('Cenário de pico (300 usuários × 1 req/s cada = 300 req/s)', { overallRate: USUARIOS });

// 2) Estresse: as 300 conexões disparam sem pausa nenhuma, para achar o limite de UMA instância.
const estresse = await rodar('Estresse (sem pausa — limite de 1 instância; informativo)', {});

const ok = pico.p97 <= 500 && pico.erros === 0 && estresse.erros === 0;
console.log(
  ok
    ? '\n✅ RNF02/RNF03 atendidos: no pico, p97,5 ≤ 500 ms (mais rigoroso que p95) e nenhum erro, nem sob estresse.'
    : '\n❌ Metas não atendidas',
);
process.exit(ok ? 0 : 1);
