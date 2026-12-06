/** Cliente HTTP da API REST. Anexa o token JWT e padroniza os erros. */
export class ErroApi extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly codigo?: string,
    readonly detalhes?: { campo: string; mensagem: string }[],
  ) {
    super(message);
  }
}

const CHAVE_TOKEN = 'cantina.token';
export const tokenStorage = {
  get: () => localStorage.getItem(CHAVE_TOKEN),
  set: (t: string) => localStorage.setItem(CHAVE_TOKEN, t),
  clear: () => localStorage.removeItem(CHAVE_TOKEN),
};

export async function api<T = unknown>(caminho: string, opcoes: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const token = tokenStorage.get();
  const resposta = await fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? (opcoes.corpo ? 'POST' : 'GET'),
    headers: {
      ...(opcoes.corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
  });
  if (resposta.status === 204) return undefined as T;
  const tipo = resposta.headers.get('content-type') ?? '';
  const dados = tipo.includes('application/json') ? await resposta.json() : await resposta.blob();
  if (!resposta.ok) {
    if (resposta.status === 401 && token) {
      tokenStorage.clear();
    }
    const erro = (dados as { erro?: { mensagem: string; codigo: string; detalhes?: { campo: string; mensagem: string }[] } }).erro;
    const detalhe = erro?.detalhes?.[0] as { mensagem?: string } | undefined;
    throw new ErroApi(detalhe?.mensagem ?? erro?.mensagem ?? 'Erro inesperado', resposta.status, erro?.codigo, erro?.detalhes);
  }
  return dados as T;
}
