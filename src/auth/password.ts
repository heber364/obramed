import { hash, verify } from '@node-rs/argon2';

// Argon2id with the minimum parameters recommended by OWASP
// (19 MiB of memory, 2 iterations, 1 thread). It is slow on purpose:
// every attempt to guess a leaked password is expensive for the attacker.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(storedHash: string, password: string): Promise<boolean> {
  try {
    return await verify(storedHash, password);
  } catch {
    return false;
  }
}

// Hash of an arbitrary password, used when the email does not exist. Checking
// against it takes as long as a real login, so the response time does not
// reveal which emails have an account.
let dummyHash: Promise<string> | undefined;
export function dummyHashForUnknownEmail(): Promise<string> {
  dummyHash ??= hashPassword('senha-ficticia-para-tempo-constante');
  return dummyHash;
}
