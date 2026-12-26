const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockStore.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockStore.delete(k);
  }),
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async (_alg: string, text: string) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('crypto').createHash('sha256').update(text).digest('hex'),
  ),
  randomUUID: jest.fn(() => `sal-${Math.random()}`),
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => false),
  isEnrolledAsync: jest.fn(async () => false),
  authenticateAsync: jest.fn(async () => ({ success: false })),
}));

// eslint-disable-next-line import/first
import {
  clearSecurity,
  getPinFailures,
  MAX_PIN_ATTEMPTS,
  registerPinAttempt,
  getLockMode,
  getPinLength,
  hasPin,
  isLockConfigured,
  isValidPin,
  removePin,
  setPin,
  verifyPin,
} from '../pin';

describe('PIN', () => {
  beforeEach(() => mockStore.clear());

  it('valida formato (4 a 6 números)', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
  });

  it('guarda hash con sal (nunca el PIN) y lo verifica', async () => {
    await setPin('4821');
    expect([...mockStore.values()]).not.toContain('4821');
    expect(await hasPin()).toBe(true);
    expect(await getPinLength()).toBe(4);
    expect(await verifyPin('4821')).toBe(true);
    expect(await verifyPin('0000')).toBe(false);
    expect(await getLockMode()).toBe('inmediato');
    expect(await isLockConfigured()).toBe(true);
  });

  it('quitar el PIN desactiva el bloqueo', async () => {
    await setPin('123456');
    await removePin();
    expect(await hasPin()).toBe(false);
    expect(await getLockMode()).toBe('desactivado');
    expect(await verifyPin('123456')).toBe(false);
  });
});

describe('intentos de PIN', () => {
  beforeEach(() => mockStore.clear());

  it('después de 5 intentos fallidos pide cerrar sesión', async () => {
    await setPin('1234');
    expect(MAX_PIN_ATTEMPTS).toBe(5);
    for (let i = 1; i <= 4; i++) {
      const r = await registerPinAttempt('0000');
      expect(r).toEqual({ ok: false, left: 5 - i, signOut: false });
    }
    expect(await registerPinAttempt('9999')).toEqual({ ok: false, left: 0, signOut: true });
  });

  it('acertar reinicia el conteo', async () => {
    await setPin('1234');
    await registerPinAttempt('0000');
    await registerPinAttempt('0000');
    expect(await registerPinAttempt('1234')).toEqual({ ok: true, left: 5, signOut: false });
    expect(await getPinFailures()).toBe(0);
  });

  it('cerrar y abrir la app no reinicia el conteo (se guarda en el llavero)', async () => {
    await setPin('1234');
    await registerPinAttempt('0000');
    await registerPinAttempt('0000');
    await registerPinAttempt('0000');
    expect(await getPinFailures()).toBe(3);
    expect(mockStore.get('stabl.pin.fails')).toBe('3');
  });

  it('crear PIN nuevo o salir limpia el conteo', async () => {
    await setPin('1234');
    await registerPinAttempt('0000');
    await setPin('5678');
    expect(await getPinFailures()).toBe(0);
    await registerPinAttempt('0000');
    await clearSecurity();
    expect(await getPinFailures()).toBe(0);
  });
});
