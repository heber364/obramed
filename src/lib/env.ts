import 'server-only';
import { z } from 'zod';

// Lê e valida as variáveis de ambiente uma vez. Se faltar algo, a aplicação
// para no início com uma mensagem clara, em vez de falhar no meio de uma
// requisição. Nada aqui é exposto ao navegador (sem prefixo NEXT_PUBLIC_).
const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgres'),
  // Vercel Blob privado das fotos (#13). Opcionais: sem nenhum dos dois, em
  // produção o envio de fotos responde que ainda não está ligado.
  BLOB_READ_WRITE_TOKEN: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  BLOB_STORE_ID: z
    .string()
    .optional()
    .transform((v) => v || undefined),
});

export const env = esquema.parse(process.env);
