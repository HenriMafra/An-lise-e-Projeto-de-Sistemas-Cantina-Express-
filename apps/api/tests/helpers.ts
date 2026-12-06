import request from 'supertest';
import { criarContainer } from '../src/container.js';
import { criarApp } from '../src/app.js';
import { Database } from '../src/database/Database.js';
import { AuthService } from '../src/services/AuthService.js';
import { MemoriaMailer } from '../src/notifications/Mailer.js';
import type { Perfil } from '../src/generated/prisma/client.js';

/** Cria uma aplicação nova (container novo) para cada arquivo de teste. */
export function criarAmbiente() {
  const mailer = new MemoriaMailer();
  const c = criarContainer({ mailer });
  const app = criarApp(c);
  return { c, app, mailer, api: () => request(app) };
}

/** Apaga todos os dados (mantém a estrutura) para cada teste começar do zero. */
export async function limparBanco() {
  const db = Database.get();
  const tabelas = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tabelas.length) await db.$executeRawUnsafe(`TRUNCATE ${tabelas.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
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
