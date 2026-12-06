import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { pino } from 'pino';
import type { Container } from './container.js';
import { criarRotas } from './routes/index.js';
import { naoEncontrado, tratarErros } from './middlewares/tratarErros.js';

/** Monta a aplicação Express (sem abrir porta), para ser usada pelo servidor e pelos testes. */
export function criarApp(c: Container) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:', 'https:'], 'connect-src': ["'self'", 'ws:', 'wss:'] },
      },
    }),
  );
  app.use(cors({ origin: c.config.webUrl, credentials: true }));
  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  if (c.config.ambiente !== 'test') {
    // Log estruturado (JSON) com escrita assíncrona: não trava a requisição esperando o disco.
    const logger = pino({ level: 'info' }, pino.destination({ sync: false }));
    app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/saude' } }));
  }

  app.use('/api', criarRotas(c));

  // Produção: a mesma aplicação entrega o site React compilado (SPA).
  const dist = c.config.webDist && resolve(c.config.webDist);
  if (dist && existsSync(join(dist, 'index.html'))) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get(/^(?!\/api\/|\/socket\.io\/).*/, (_req, res) => res.sendFile(join(dist, 'index.html')));
  }

  app.use(naoEncontrado);
  app.use(tratarErros);
  return app;
}
