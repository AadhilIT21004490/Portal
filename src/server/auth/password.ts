import "server-only";
import { hash, verify } from "@node-rs/argon2";

/** Argon2id with the library's defaults (NFR-1.2). */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// A real hash of a random string: verifying against it when the user does not
// exist keeps response time the same, so timing does not reveal which emails exist.
const DUMMY_HASH = hash(`dummy-${Math.random()}`);
export async function burnPasswordCheck(password: string): Promise<void> {
  await verifyPassword(await DUMMY_HASH, password);
}
