import type { Usuario } from '../generated/prisma/client.js';

/** VIEW (MVC): define o formato JSON de um usuário. Nunca expõe senhaHash. */
export const UsuarioView = {
  toJSON(u: Usuario) {
    return {
      id: u.id,
      nome: u.nome,
      email: u.email,
      perfil: u.perfil,
      canalNotificacao: u.canalNotificacao,
      emailConfirmado: u.emailConfirmado,
      ativo: u.ativo,
    };
  },
};
