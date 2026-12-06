import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { Config } from '../config/Config.js';

/**
 * PADRÃO SINGLETON — um único gerenciador de conexões (pool) por processo.
 *
 * Cada PrismaClient abre o seu próprio pool de conexões com o PostgreSQL. Se cada
 * service criasse o seu, o banco esgotaria as conexões no pico do intervalo (RNF03).
 * Com várias instâncias da API (escala horizontal), cada processo tem o seu pool:
 * o Singleton é "por servidor", não global.
 */
export class Database {
  private static cliente: PrismaClient | undefined;

  private constructor() {}

  static get(): PrismaClient {
    if (!Database.cliente) {
      const config = Config.get();
      const adapter = new PrismaPg({ connectionString: config.databaseUrl, max: config.dbPoolMax });
      Database.cliente = new PrismaClient({ adapter });
    }
    return Database.cliente;
  }

  static async desconectar() {
    await Database.cliente?.$disconnect();
    Database.cliente = undefined;
  }
}

export type Db = PrismaClient;
