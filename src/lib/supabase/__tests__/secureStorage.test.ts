import { CHUNK_SIZE, createChunkedStorage, type KV } from '../secureStorage';

function memory(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

describe('sesión en almacenamiento seguro (por partes)', () => {
  const KEY = 'sb-proyecto-auth-token';

  it('guarda y lee valores grandes en partes que caben en el llavero', async () => {
    const secure = memory();
    const s = createChunkedStorage(secure);
    const big = JSON.stringify({ access_token: 'x'.repeat(5000), user: { nombre: 'Ñandú' } });
    await s.setItem(KEY, big);
    expect(await s.getItem(KEY)).toBe(big);
    for (const [k, v] of secure.data) {
      if (k !== `${KEY}.n`) expect(v.length).toBeLessThanOrEqual(CHUNK_SIZE);
      expect(k).toMatch(/^[A-Za-z0-9._-]+$/);
    }
  });

  it('al guardar algo más corto borra las partes sobrantes', async () => {
    const secure = memory();
    const s = createChunkedStorage(secure);
    await s.setItem(KEY, 'a'.repeat(CHUNK_SIZE * 3));
    await s.setItem(KEY, 'corto');
    expect(await s.getItem(KEY)).toBe('corto');
    expect([...secure.data.keys()].sort()).toEqual([`${KEY}.0`, `${KEY}.n`]);
  });

  it('borrar quita todas las partes', async () => {
    const secure = memory();
    const s = createChunkedStorage(secure);
    await s.setItem(KEY, 'a'.repeat(CHUNK_SIZE * 2 + 1));
    await s.removeItem(KEY);
    expect(secure.data.size).toBe(0);
    expect(await s.getItem(KEY)).toBeNull();
  });

  it('si falta una parte, no regresa una sesión rota', async () => {
    const secure = memory();
    const s = createChunkedStorage(secure);
    await s.setItem(KEY, 'a'.repeat(CHUNK_SIZE * 2));
    secure.data.delete(`${KEY}.1`);
    expect(await s.getItem(KEY)).toBeNull();
  });

  it('migra la sesión vieja de AsyncStorage y la borra de ahí', async () => {
    const secure = memory();
    const legacy = memory();
    legacy.data.set(KEY, '{"vieja":true}');
    const s = createChunkedStorage(secure, legacy);
    expect(await s.getItem(KEY)).toBe('{"vieja":true}');
    expect(legacy.data.has(KEY)).toBe(false);
    expect(secure.data.get(`${KEY}.0`)).toBe('{"vieja":true}');
  });

  it('borrar también limpia lo viejo de AsyncStorage', async () => {
    const secure = memory();
    const legacy = memory();
    legacy.data.set(KEY, 'x');
    const s = createChunkedStorage(secure, legacy);
    await s.removeItem(KEY);
    expect(legacy.data.size).toBe(0);
  });
});
