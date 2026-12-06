import { createServer } from 'node:http';
import { criarContainer } from './container.js';
import { criarApp } from './app.js';
import { Database } from './database/Database.js';
import { ligarTempoReal } from './realtime/TempoReal.js';
import { iniciarAgendador } from './jobs/Agendador.js';

const container = criarContainer();
const app = criarApp(container);
const servidor = createServer(app);
ligarTempoReal(servidor, container);
iniciarAgendador(container);

servidor.listen(container.config.porta, () => {
  console.info(`🍔 Cantina Express API em ${container.config.apiUrl} (ambiente: ${container.config.ambiente})`);
});

async function encerrar() {
  servidor.close();
  await Database.desconectar();
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
