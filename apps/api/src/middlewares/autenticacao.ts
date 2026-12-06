import type { NextFunction, Request, Response } from 'express';
import type { Db } from '../database/Database.js';
import type { Perfil } from '../generated/prisma/client.js';
import type { AuthService } from '../services/AuthService.js';
import { AcessoNegadoError, NaoAutenticadoError } from '../shared/erros.js';
import type { Ator } from '../shared/tipos.js';

/**
 * Lê o token JWT do cabeçalho "Authorization: Bearer <token>" e confere se a conta
 * continua ativa (RF17: conta desativada não entra, mesmo com token ainda válido).
 */
export function autenticar(auth: AuthService, db: Db) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new NaoAutenticadoError();
    const payload = auth.verificarToken(token);
    const usuario = await db.usuario.findUnique({ where: { id: payload.sub }, select: { id: true, perfil: true, nome: true, ativo: true } });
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
