import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Arquitetura por interfaces: o app (src/app, src/auth, src/dominio) não
    // conhece o banco. Ele usa as portas de src/dominio e pega a implementação
    // em @/infra/dados. Só src/infra, scripts/ e tests/ falam com o banco.
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'pg', message: 'Acesso ao banco só em src/infra. Use dados() de @/infra/dados.' },
            { name: 'kysely', message: 'Acesso ao banco só em src/infra. Use dados() de @/infra/dados.' },
            {
              name: '@vercel/blob',
              message:
                'Fotos só pela porta de @/dominio/armazenamento. Use armazenamento() de @/infra/armazenamento.',
            },
          ],
          patterns: [
            {
              group: [
                '@/infra/postgres/*',
                '@/infra/memoria/*',
                '@/infra/vercel-blob/*',
                '@/infra/asaas/*',
                '**/infra/postgres/*',
                '**/infra/memoria/*',
                '**/infra/vercel-blob/*',
                '**/infra/asaas/*',
              ],
              message:
                'Dependa das interfaces de @/dominio e de dados() em @/infra/dados, não de um adaptador.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/infra/**', 'scripts/**', 'tests/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'coverage/**', 'next-env.d.ts']),
]);
