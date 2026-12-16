import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      // 'server-only' quebra fora do Next; nos testes ele vira um módulo vazio.
      'server-only': path.resolve(__dirname, 'tests/server-only-vazio.ts'),
    },
  },
  test: {
    environment: 'node',
    projects: [
      { extends: true, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'integracao',
          include: ['tests/integracao/**/*.test.ts'],
          globalSetup: ['tests/preparar-banco.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
});
