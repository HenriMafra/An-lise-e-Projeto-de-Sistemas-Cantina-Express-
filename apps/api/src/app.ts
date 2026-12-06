import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import type { Container } from './container.js';
import { criarRotas } from './routes/index.js';
import { naoEncontrado, tratarErros } from './middlewares/tratarErros.js';

/** Monta a aplicação Express (sem abrir porta), para ser usada pelo servidor e pelos testes. */
export function criarApp(c: Container) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: c.config.webUrl, credentials: true }));
  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  if (c.config.ambiente !== 'test') app.use(pinoHttp({ level: 'info', autoLogging: { ignore: (req) => req.url === '/api/saude' } }));

  app.use('/api', criarRotas(c));
  app.use(naoEncontrado);
  app.use(tratarErros);
  return app;
}
