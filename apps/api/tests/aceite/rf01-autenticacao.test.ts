import { beforeEach, describe, expect, it } from 'vitest';
import { Database } from '../../src/database/Database.js';
import { criarAmbiente, criarUsuario, limparBanco } from '../helpers.js';

const { api, mailer, c } = criarAmbiente();
const db = Database.get();

beforeEach(async () => {
  await limparBanco();
  mailer.enviados.length = 0;
});

describe('RF01 — Cadastro e login com e-mail institucional', () => {
  it('recusa e-mail fora do domínio da instituição', async () => {
    const res = await api().post('/api/auth/cadastro').send({ nome: 'Ana', email: 'ana@gmail.com', senha: 'senha12345' });
    expect(res.status).toBe(400);
    expect(await db.usuario.count()).toBe(0);
  });

  it('cadastra com e-mail institucional, guarda só o hash da senha e envia o link de confirmação', async () => {
    const res = await api().post('/api/auth/cadastro').send({ nome: 'Ana', email: 'Ana@SempreCEUB.com', senha: 'senha12345' });
    expect(res.status).toBe(201);
    expect(res.body.usuario).not.toHaveProperty('senhaHash');
    const usuario = await db.usuario.findUniqueOrThrow({ where: { email: 'ana@sempreceub.com' } });
    expect(usuario.senhaHash).not.toContain('senha12345'); // RNF05
    expect(usuario.senhaHash).toMatch(/^\$2[aby]\$/); // formato bcrypt
    expect(mailer.enviados).toHaveLength(1);
    expect(mailer.enviados[0].texto).toContain('/api/auth/confirmar-email?token=');
  });

  it('a conta só é ativada pelo link: antes disso o login é recusado', async () => {
    await api().post('/api/auth/cadastro').send({ nome: 'Ana', email: 'ana@sempreceub.com', senha: 'senha12345' });
    const antes = await api().post('/api/auth/login').send({ email: 'ana@sempreceub.com', senha: 'senha12345' });
    expect(antes.status).toBe(422);
    expect(antes.body.erro.codigo).toBe('EMAIL_NAO_CONFIRMADO');

    const link = new URL(mailer.enviados[0].texto.match(/http\S+/)![0]);
    const confirmacao = await api().get(link.pathname + link.search);
    expect(confirmacao.status).toBe(302);
    expect(confirmacao.headers.location).toContain('confirmado=1');

    const depois = await api().post('/api/auth/login').send({ email: 'ana@sempreceub.com', senha: 'senha12345' });
    expect(depois.status).toBe(200);
    expect(depois.body.token).toBeTruthy();
  });

  it('não permite cadastrar o mesmo e-mail duas vezes', async () => {
    await api().post('/api/auth/cadastro').send({ nome: 'Ana', email: 'ana@sempreceub.com', senha: 'senha12345' });
    const res = await api().post('/api/auth/cadastro').send({ nome: 'Ana', email: 'ana@sempreceub.com', senha: 'senha12345' });
    expect(res.status).toBe(409);
  });

  it('senha errada → 401 com mensagem genérica', async () => {
    const u = await criarUsuario('CLIENTE');
    const res = await api().post('/api/auth/login').send({ email: u.email, senha: 'errada' });
    expect(res.status).toBe(401);
    expect(res.body.erro.mensagem).toBe('E-mail ou senha inválidos');
  });

  it('token JWT dá acesso a /auth/eu; sem token ou com token adulterado → 401 (RNF05)', async () => {
    const u = await criarUsuario('CLIENTE');
    const token = c.auth.gerarToken(u);
    expect((await api().get('/api/auth/eu').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect((await api().get('/api/auth/eu')).status).toBe(401);
    expect((await api().get('/api/auth/eu').set('Authorization', `Bearer ${token}x`)).status).toBe(401);
  });
});
