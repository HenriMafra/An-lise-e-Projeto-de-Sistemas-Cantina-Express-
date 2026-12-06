import type { Request, Response } from 'express';
import { z } from 'zod';
import type { TurnoService } from '../services/TurnoService.js';
import { HHMM } from '../domain/horario.js';

const turnoSchema = z.object({
  nome: z.string().trim().min(2).max(40),
  inicio: z.string().regex(HHMM, 'Use HH:MM'),
  fim: z.string().regex(HHMM, 'Use HH:MM'),
  capacidadePorJanela: z.number().int().min(1).max(500),
  diasSemana: z.array(z.number().int().min(0).max(6)).min(1),
  ativo: z.boolean().optional(),
});

/** RF15 — turnos e capacidade (somente admin). */
export class TurnoController {
  constructor(private readonly turnos: TurnoService) {}
  listar = async (_req: Request, res: Response) => res.json(await this.turnos.listar());
  criar = async (req: Request, res: Response) => res.status(201).json(await this.turnos.criar(turnoSchema.parse(req.body)));
  atualizar = async (req: Request, res: Response) =>
    res.json(await this.turnos.atualizar(z.string().uuid().parse(req.params.id), turnoSchema.partial().parse(req.body)));
}
