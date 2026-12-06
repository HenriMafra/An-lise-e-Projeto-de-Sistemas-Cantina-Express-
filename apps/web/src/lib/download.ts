import { api } from './api';

/** Baixa um arquivo de uma rota autenticada (o token vai no cabeçalho, não na URL). */
export async function baixar(caminho: string, nomeArquivo: string) {
  const dados = await api<Blob | object>(caminho);
  const blob = dados instanceof Blob ? dados : new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nomeArquivo });
  a.click();
  URL.revokeObjectURL(url);
}
