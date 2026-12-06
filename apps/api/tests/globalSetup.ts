import { execSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './env.js';

/** Antes de todos os testes: aplica as migrations no banco de teste. */
export default function () {
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL } });
}
