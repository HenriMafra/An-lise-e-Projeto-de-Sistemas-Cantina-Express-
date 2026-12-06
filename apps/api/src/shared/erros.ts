/**
 * Erros de aplicação. Cada um carrega o status HTTP; o middleware tratarErros
 * transforma em resposta JSON. Assim os services não conhecem Express (camadas separadas).
 */
export class AppError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly codigo: string,
    readonly detalhes?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ErroValidacao extends AppError {
  constructor(message: string, detalhes?: unknown) {
    super(message, 400, 'VALIDACAO', detalhes);
  }
}
export class NaoAutenticadoError extends AppError {
  constructor(message = 'Autenticação necessária') {
    super(message, 401, 'NAO_AUTENTICADO');
  }
}
export class AcessoNegadoError extends AppError {
  constructor(message = 'Seu perfil não tem permissão para esta operação') {
    super(message, 403, 'ACESSO_NEGADO');
  }
}
export class NaoEncontradoError extends AppError {
  constructor(recurso: string) {
    super(`${recurso} não encontrado`, 404, 'NAO_ENCONTRADO');
  }
}
export class ConflitoError extends AppError {
  constructor(message: string) {
    super(message, 409, 'CONFLITO');
  }
}
export class RegraNegocioError extends AppError {
  constructor(message: string, codigo = 'REGRA_DE_NEGOCIO') {
    super(message, 422, codigo);
  }
}
export class ServicoIndisponivelError extends AppError {
  constructor(message: string) {
    super(message, 503, 'SERVICO_INDISPONIVEL');
  }
}
