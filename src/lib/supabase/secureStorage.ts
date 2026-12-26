/**
 * Almacenamiento de la sesión en el llavero del teléfono (SecureStore: Keychain en iOS,
 * Keystore en Android). Algunas versiones de iOS rechazan valores de más de ~2 KB y la
 * sesión de Supabase pesa más, así que se guarda en partes: `clave.0`, `clave.1`… y
 * `clave.n` con cuántas son. Si había una sesión en AsyncStorage (versiones anteriores),
 * se pasa al llavero y se borra de ahí.
 */
export interface KV {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Caracteres por parte (holgado: con acentos, un carácter puede ocupar 2-3 bytes). */
export const CHUNK_SIZE = 600;

const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;

export function createChunkedStorage(secure: KV, legacy?: KV): KV {
  const readCount = async (key: string): Promise<number | null> => {
    const raw = await secure.getItem(countKey(key));
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 && n < 1000 ? n : null;
  };

  const removeParts = async (key: string, from: number, to: number) => {
    for (let i = from; i < to; i++) await secure.removeItem(partKey(key, i));
  };

  const storage: KV = {
    async getItem(key) {
      const n = await readCount(key);
      if (n === null) {
        const old = legacy ? await legacy.getItem(key) : null;
        if (old === null) return null;
        await storage.setItem(key, old);
        await legacy?.removeItem(key);
        return old;
      }
      let out = '';
      for (let i = 0; i < n; i++) {
        const part = await secure.getItem(partKey(key, i));
        if (part === null) return null;
        out += part;
      }
      return out;
    },
    async setItem(key, value) {
      const prev = (await readCount(key)) ?? 0;
      const n = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
      for (let i = 0; i < n; i++) {
        await secure.setItem(partKey(key, i), value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
      }
      await secure.setItem(countKey(key), String(n));
      await removeParts(key, n, prev);
    },
    async removeItem(key) {
      const n = (await readCount(key)) ?? 0;
      await removeParts(key, 0, n);
      await secure.removeItem(countKey(key));
      await legacy?.removeItem(key);
    },
  };
  return storage;
}
