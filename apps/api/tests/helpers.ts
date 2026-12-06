import request from 'supertest';
import { criarContainer } from '../src/container.js';
import { criarApp } from '../src/app.js';
import { Database } from '../src/database/Database.js';
import { AuthService } from '../src/services/AuthService.js';
import { MemoriaMailer } from '../src/notifications/Mailer.js';
import type { Perfil } from '../src/generated/prisma/client.js';
import { RelogioFixo } from '../src/domain/Relogio.js';
import type { Express } from 'express';

/** Segunda-feira, 7/12/2026, 10:00 em Brasília (13:00 UTC). */
export const SEGUNDA_10H = new Date('2026-12-07T13:00:00.000Z');

const containers: ReturnType<typeof criarContainer>[] = [];

/** Cria uma aplicação nova (container novo) para cada arquivo de teste. */
export function criarAmbiente() {
  const mailer = new MemoriaMailer();
  const relogio = new RelogioFixo(SEGUNDA_10H);
  let app: Express | undefined;
  // Os gateways simulados entregam o webhook direto na aplicação (sem rede).
  const entregarWebhook = async (url: string, corpo: string, cabecalhos: Record<string, string>) => {
    const r = await request(app!).post(new URL(url).pathname).set(cabecalhos).set('content-type', 'application/json').send(corpo);
    if (r.status >= 300) throw new Error(`webhook ${r.status}`);
  };
  const c = criarContainer({ mailer, relogio, entregarWebhook });
  c.sdkCartao.processamentoMs = 0;
  containers.push(c);
  app = criarApp(c);
  return { c, app, mailer, relogio, api: () => request(app!) };
}

/** Espera uma condição assíncrona ficar verdadeira (ex.: webhook do cartão chegar). */
export async function esperarAte(condicao: () => Promise<boolean>, ms = 3000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (await condicao()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('Condição não satisfeita a tempo');
}

export async function criarTurno(dados: { inicio?: string; fim?: string; capacidadePorJanela?: number } = {}) {
  return Database.get().turno.create({
    data: { nome: 'Manhã', inicio: dados.inicio ?? '07:00', fim: dados.fim ?? '12:00', capacidadePorJanela: dados.capacidadePorJanela ?? 20, diasSemana: [1, 2, 3, 4, 5, 6] },
  });
}

/** Monta o cenário completo: turno, produto, cliente logado e um pedido criado. */
export async function cenarioPedido(amb: ReturnType<typeof criarAmbiente>, opcoes: { capacidade?: number } = {}) {
  await criarTurno({ capacidadePorJanela: opcoes.capacidade });
  const { produto, adicionais } = await criarProduto({ precoCentavos: 1500, adicionais: [{ nome: 'Ovo', precoCentavos: 200 }] });
  const cliente = await logarComo(amb.c, 'CLIENTE');
  const horarios = (await amb.api().get('/api/horarios-disponiveis')).body as { inicio: string }[];
  const criarPedido = async (auth = cliente.auth) =>
    amb
      .api()
      .post('/api/pedidos')
      .set(auth)
      .send({ itens: [{ produtoId: produto.id, quantidade: 1, adicionais: [adicionais[0].id] }], retiradaEm: horarios[0].inicio });
  const pedido = (await criarPedido()).body;
  return { produto, adicionais, cliente, horarios, pedido, criarPedido };
}

/** Paga um pedido por Pix e simula o cliente pagando no banco (webhook). */
export async function pagarComPix(amb: ReturnType<typeof criarAmbiente>, pedidoId: string, auth: Record<string, string>) {
  const r = await amb.api().post(`/api/pedidos/${pedidoId}/pagamento`).set(auth).send({ metodo: 'PIX' });
  await amb.c.sdkPix.simularPagamento(r.body.pagamento.referencia);
  await amb.c.eventos.aguardar();
  return r;
}

/** Apaga todos os dados (mantém a estrutura) para cada teste começar do zero. */
export async function limparBanco() {
  const db = Database.get();
  const tabelas = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tabelas.length) await db.$executeRawUnsafe(`TRUNCATE ${tabelas.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  for (const c of containers) {
    c.turnos.limparCache();
    c.cardapio.invalidar();
  }
}

let seq = 0;
export async function criarUsuario(perfil: Perfil = 'CLIENTE', extra: { email?: string; ativo?: boolean } = {}) {
  const db = Database.get();
  const email = extra.email ?? `${perfil.toLowerCase()}${++seq}@${perfil === 'CLIENTE' ? 'sempreceub.com' : 'cantina.local'}`;
  return db.usuario.create({
    data: { nome: `Teste ${perfil}`, email, senhaHash: await AuthService.hashSenha('senha12345'), perfil, emailConfirmado: true, ativo: extra.ativo ?? true },
  });
}

/** Cria um usuário e devolve o cabeçalho Authorization pronto. */
export async function logarComo(c: ReturnType<typeof criarContainer>, perfil: Perfil = 'CLIENTE') {
  const usuario = await criarUsuario(perfil);
  return { usuario, auth: { Authorization: `Bearer ${c.auth.gerarToken(usuario)}` } };
}

export async function criarProduto(dados: { nome?: string; precoCentavos?: number; esgotado?: boolean; adicionais?: { nome: string; precoCentavos: number }[] } = {}) {
  const db = Database.get();
  const adicionais = await Promise.all((dados.adicionais ?? []).map((a) => db.adicional.create({ data: a })));
  const produto = await db.produto.create({
    data: {
      nome: dados.nome ?? 'X-Burger',
      precoCentavos: dados.precoCentavos ?? 1500,
      esgotado: dados.esgotado ?? false,
      adicionais: { create: adicionais.map((a) => ({ adicionalId: a.id })) },
    },
  });
  return { produto, adicionais };
}
