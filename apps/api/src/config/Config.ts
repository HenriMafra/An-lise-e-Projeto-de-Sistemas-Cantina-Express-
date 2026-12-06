import 'dotenv/config';
import { z } from 'zod';

/**
 * PADRÃO SINGLETON — uma única configuração por processo do servidor.
 *
 * Por quê: a configuração é lida e validada UMA vez (falha rápido se faltar variável)
 * e todos os módulos enxergam os mesmos valores. O construtor é privado: só se obtém
 * a instância por Config.get().
 */
const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().min(1),
  /** Conexões simultâneas com o PostgreSQL por instância da API. */
  DB_POOL_MAX: z.coerce.number().default(20),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET precisa ter pelo menos 16 caracteres'),
  JWT_EXPIRACAO: z.string().default('8h'),
  DOMINIOS_INSTITUCIONAIS: z.string().default('sempreceub.com,ceub.edu.br'),
  WEB_URL: z.string().default('http://localhost:5173'),
  API_URL: z.string().default('http://localhost:3333'),
  SMTP_URL: z.string().optional(),
  EMAIL_REMETENTE: z.string().default('Cantina Express <nao-responda@cantina.local>'),
  CACHE_CARDAPIO_SEGUNDOS: z.coerce.number().default(60),
  ANTECEDENCIA_MINUTOS: z.coerce.number().default(15),
  MINUTOS_PARA_PAGAR: z.coerce.number().default(10),
  GATEWAY_TIMEOUT_MS: z.coerce.number().default(30_000),
  PIX_WEBHOOK_SECRET: z.string().default('segredo-webhook-pix-sandbox'),
  CARTAO_WEBHOOK_SECRET: z.string().default('segredo-webhook-cartao-sandbox'),
  SANDBOX_PAGAMENTOS: z.enum(['true', 'false']).default('true'),
  /** Pasta do site compilado (apps/web/dist). Se existir, a API também serve o site (deploy em 1 container). */
  WEB_DIST: z.string().optional(),
});

export class Config {
  private static instancia: Config | undefined;

  readonly ambiente: 'development' | 'test' | 'production';
  readonly porta: number;
  readonly databaseUrl: string;
  readonly dbPoolMax: number;
  readonly jwtSecret: string;
  readonly jwtExpiracao: string;
  readonly dominiosInstitucionais: string[];
  readonly webUrl: string;
  readonly apiUrl: string;
  readonly smtpUrl?: string;
  readonly emailRemetente: string;
  readonly cacheCardapioSegundos: number;
  readonly antecedenciaMinutos: number;
  readonly minutosParaPagar: number;
  readonly gatewayTimeoutMs: number;
  readonly pixWebhookSecret: string;
  readonly cartaoWebhookSecret: string;
  readonly sandboxPagamentos: boolean;
  readonly webDist?: string;

  private constructor() {
    const env = esquema.parse(process.env);
    this.ambiente = env.NODE_ENV;
    this.porta = env.PORT;
    this.databaseUrl = env.DATABASE_URL;
    this.dbPoolMax = env.DB_POOL_MAX;
    this.jwtSecret = env.JWT_SECRET;
    this.jwtExpiracao = env.JWT_EXPIRACAO;
    this.dominiosInstitucionais = env.DOMINIOS_INSTITUCIONAIS.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
    this.webUrl = env.WEB_URL;
    this.apiUrl = env.API_URL;
    this.smtpUrl = env.SMTP_URL || undefined;
    this.emailRemetente = env.EMAIL_REMETENTE;
    this.cacheCardapioSegundos = env.CACHE_CARDAPIO_SEGUNDOS;
    this.antecedenciaMinutos = env.ANTECEDENCIA_MINUTOS;
    this.minutosParaPagar = env.MINUTOS_PARA_PAGAR;
    this.gatewayTimeoutMs = env.GATEWAY_TIMEOUT_MS;
    this.pixWebhookSecret = env.PIX_WEBHOOK_SECRET;
    this.cartaoWebhookSecret = env.CARTAO_WEBHOOK_SECRET;
    this.sandboxPagamentos = env.SANDBOX_PAGAMENTOS === 'true';
    this.webDist = env.WEB_DIST || undefined;
  }

  static get(): Config {
    if (!Config.instancia) Config.instancia = new Config();
    return Config.instancia;
  }

  get emProducao() {
    return this.ambiente === 'production';
  }
}
