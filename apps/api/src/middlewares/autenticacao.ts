import type { NextFunction, Request, Response } from 'express';
import type { Db } from '../database/Database.js';
import type { Perfil } from '../generated/prisma/client.js';
import type { AuthService } from '../services/AuthService.js';
import { AcessoNegadoError, NaoAutenticadoError } from '../shared/erros.js';
import type { Ator } from '../shared/tipos.js';

type UsuarioSessao = { id: string; perfil: Perfil; nome: string; ativo: boolean };

/**
 * Cache curto (30 s) de "quem é e se está ativo", para não consultar o banco em toda
 * requisição no pico (RNF02). Quando o admin desativa/altera alguém, o evento
 * "usuario.alterado" remove a entrada na hora (RF17 continua imediato).
 */
export class CacheSessoes {
  private itens = new Map<string, { u: UsuarioSessao | null; expira: number }>();
  constructor(private readonly ttlMs = 30_000) {}
  async obter(id: string, buscar: () => Promise<UsuarioSessao | null>) {
    const item = this.itens.get(id);
    if (item && item.expira > Date.now()) return item.u;
    const u = await buscar();
    this.itens.set(id, { u, expira: Date.now() + this.ttlMs });
    return u;
  }
  invalidar(id: string) {
    this.itens.delete(id);
  }
}

/**
 * Lê o token JWT do cabeçalho "Authorization: Bearer <token>" e confere se a conta
 * continua ativa (RF17: conta desativada não entra, mesmo com token ainda válido).
 */
export function autenticar(auth: AuthService, db: Db, cache: CacheSessoes) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new NaoAutenticadoError();
    const payload = auth.verificarToken(token);
    const usuario = await cache.obter(payload.sub, () =>
      db.usuario.findUnique({ where: { id: payload.sub }, select: { id: true, perfil: true, nome: true, ativo: true } }),
    );
    if (!usuario || !usuario.ativo) throw new NaoAutenticadoError('Conta desativada ou inexistente');
    req.ator = { id: usuario.id, perfil: usuario.perfil, nome: usuario.nome };
    next();
  };
}

/**
 * Controle de acesso por perfil na borda HTTP (RNF06): perfil errado → 403.
 * É a mesma ideia do Proxy de proteção, aplicada à rota inteira.
 */
export function autorizar(...perfis: Perfil[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.ator) throw new NaoAutenticadoError();
    if (!perfis.includes(req.ator.perfil)) throw new AcessoNegadoError();
    next();
  };
}

export function ator(req: Request): Ator {
  if (!req.ator) throw new NaoAutenticadoError();
  return req.ator;
}
