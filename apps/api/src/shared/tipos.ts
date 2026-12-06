import type { Perfil } from '../generated/prisma/client.js';

/** Quem está executando a operação (vem do token JWT). */
export interface Ator {
  id: string;
  perfil: Perfil;
  nome: string;
}
