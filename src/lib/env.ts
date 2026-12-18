import 'server-only';
import { z } from 'zod';

// Lê e valida as variáveis de ambiente uma vez, na primeira leitura. Se faltar
// algo, para com a mensagem clara do zod. Nada aqui é exposto ao navegador
// (sem prefixo NEXT_PUBLIC_).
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
  // Cobrança do Pro pelo Asaas sandbox (#79). Opcionais: sem a chave, as telas
  // dizem que a assinatura ainda não está ligada; sem o token, o webhook
  // responde 503. O Héber cadastra as duas na Vercel como Sensitive.
  ASAAS_API_KEY: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  ASAAS_WEBHOOK_TOKEN: z
    .string()
    .optional()
    .transform((v) => v || undefined),
});

type Env = z.infer<typeof esquema>;

let carregado: Env | undefined;

/**
 * As variáveis são validadas na primeira leitura, não quando o módulo carrega.
 * O `next build` carrega as rotas para coletar a configuração delas, e o build
 * de preview da Vercel não tem a DATABASE_URL (ela só existe em Production).
 * Validar no carregamento derrubava todo build de preview. Na primeira
 * requisição que usar `env`, a falta de uma variável continua parando com a
 * mensagem do zod.
 */
export const env: Readonly<Env> = new Proxy({} as Env, {
  get(_alvo, chave) {
    carregado ??= esquema.parse(process.env);
    return carregado[chave as keyof Env];
  },
});
