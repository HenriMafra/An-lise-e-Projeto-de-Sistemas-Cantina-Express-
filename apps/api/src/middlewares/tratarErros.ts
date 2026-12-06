import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../shared/erros.js';

/** Converte qualquer erro em uma resposta JSON padronizada: { erro: { codigo, mensagem } }. */
export function tratarErros(erro: unknown, req: Request, res: Response, _next: NextFunction) {
  if (erro instanceof AppError) {
    return res.status(erro.status).json({ erro: { codigo: erro.codigo, mensagem: erro.message, detalhes: erro.detalhes } });
  }
  if (erro instanceof ZodError) {
    return res.status(400).json({
      erro: {
        codigo: 'VALIDACAO',
        mensagem: 'Dados inválidos',
        detalhes: erro.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
      },
    });
  }
  if (erro instanceof SyntaxError && 'body' in erro) {
    return res.status(400).json({ erro: { codigo: 'JSON_INVALIDO', mensagem: 'JSON inválido' } });
  }
  req.log?.error?.(erro);
  if (process.env.NODE_ENV !== 'test') console.error(erro);
  return res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno do servidor' } });
}

export function naoEncontrado(_req: Request, res: Response) {
  res.status(404).json({ erro: { codigo: 'ROTA_NAO_ENCONTRADA', mensagem: 'Rota não encontrada' } });
}
