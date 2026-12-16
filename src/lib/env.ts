import 'server-only';
import { z } from 'zod';

// Lê e valida as variáveis de ambiente uma vez. Se faltar algo, a aplicação
// para no início com uma mensagem clara, em vez de falhar no meio de uma
// requisição. Nada aqui é exposto ao navegador (sem prefixo NEXT_PUBLIC_).
const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgres'),
});

export const env = esquema.parse(process.env);
