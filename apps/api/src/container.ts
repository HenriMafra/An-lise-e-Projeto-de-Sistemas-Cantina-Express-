import { Config } from './config/Config.js';
import { Database } from './database/Database.js';
import { criarEventBus } from './events/eventos.js';
import { criarMailer, type Mailer } from './notifications/Mailer.js';
import { AuthService } from './services/AuthService.js';
import { CardapioService } from './services/CardapioService.js';
import { CardapioCacheProxy } from './proxies/CardapioCacheProxy.js';
import { ProdutoService } from './services/ProdutoService.js';
import { ProdutoServiceProtectionProxy } from './proxies/ProdutoServiceProtectionProxy.js';
import { CalculadoraPreco } from './services/CalculadoraPreco.js';

export interface Substituicoes {
  mailer?: Mailer;
}

/**
 * COMPOSITION ROOT — o único lugar que conhece as classes concretas.
 * Todo o resto recebe as dependências pelo construtor (Injeção de Dependência / DIP).
 * Nos testes, basta passar substitutos (ex.: um Mailer em memória).
 */
export function criarContainer(sub: Substituicoes = {}) {
  const config = Config.get();
  const db = Database.get();
  const eventos = criarEventBus();
  const mailer = sub.mailer ?? criarMailer(config);

  const auth = new AuthService(db, config, mailer);
  const calculadora = new CalculadoraPreco(db);

  // Proxy de cache na frente do serviço real; o cache é limpo a cada mudança no cardápio (Observer).
  const cardapio = new CardapioCacheProxy(new CardapioService(db), config.cacheCardapioSegundos);
  eventos.on('cardapio.alterado', () => cardapio.invalidar());

  // Proxy de proteção na frente do serviço de gestão de produtos.
  const produtos = new ProdutoServiceProtectionProxy(new ProdutoService(db, eventos));

  return { config, db, eventos, mailer, auth, calculadora, cardapio, produtos };
}

export type Container = ReturnType<typeof criarContainer>;
