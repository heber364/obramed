import 'server-only';
import { banco } from '@/db/cliente';

// Limite de tentativas de login: freia quem tenta adivinhar senhas.
// Guardado no Postgres para valer mesmo com várias instâncias do app.
const JANELA_MS = 15 * 60 * 1000;
const MAX_POR_EMAIL = 5;
const MAX_POR_IP = 30;

export async function podeTentarLogin(email: string, ip: string): Promise<boolean> {
  const desde = new Date(Date.now() - JANELA_MS);
  const contagens = await banco()
    .selectFrom('tentativas_login')
    .select((eb) => [
      eb.fn.countAll<string>().filterWhere('chave', '=', `email:${email}`).as('porEmail'),
      eb.fn.countAll<string>().filterWhere('chave', '=', `ip:${ip}`).as('porIp'),
    ])
    .where('criado_em', '>', desde)
    .where('chave', 'in', [`email:${email}`, `ip:${ip}`])
    .executeTakeFirstOrThrow();
  return Number(contagens.porEmail) < MAX_POR_EMAIL && Number(contagens.porIp) < MAX_POR_IP;
}

export async function registrarFalhaDeLogin(email: string, ip: string): Promise<void> {
  await banco()
    .insertInto('tentativas_login')
    .values([{ chave: `email:${email}` }, { chave: `ip:${ip}` }])
    .execute();
}

export async function limparFalhasDeLogin(email: string): Promise<void> {
  await banco().deleteFrom('tentativas_login').where('chave', '=', `email:${email}`).execute();
}
