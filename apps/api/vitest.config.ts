import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    globalSetup: ['tests/globalSetup.ts'],
    // Os testes de integração compartilham o mesmo banco de teste: rodam em sequência.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/generated/**', 'src/server.ts'],
      reporter: ['text-summary', 'text', 'html'],
      // RNF09: o build falha se a cobertura cair abaixo de 70%.
      thresholds: { statements: 70, lines: 70, functions: 70, branches: 60 },
    },
  },
});
