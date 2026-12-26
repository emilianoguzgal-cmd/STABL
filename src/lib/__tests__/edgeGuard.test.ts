/**
 * @jest-environment node
 */
import {
  checkRequest,
  clientIp,
  isGuardError,
  MAX_BODY_BYTES,
  rateLimitKeys,
  readJsonBody,
  sha256Hex,
} from '../../../supabase/functions/_shared/guard';

const req = (init: RequestInit & { headers?: Record<string, string> } = {}) =>
  new Request('https://x.supabase.co/functions/v1/banxico-fx', { method: 'POST', ...init });

describe('Edge Functions: quién llama y qué manda', () => {
  it('solo POST', () => {
    expect(checkRequest(req({ method: 'GET' }))).toEqual({
      status: 405,
      error: 'Método no permitido',
    });
    expect(checkRequest(req())).toBeNull();
  });

  it('rechaza cuerpos grandes o que no son JSON', () => {
    expect(
      checkRequest(req({ headers: { 'content-length': String(MAX_BODY_BYTES + 1) } }))?.status,
    ).toBe(413);
    expect(
      checkRequest(req({ headers: { 'content-length': '5', 'content-type': 'text/plain' } }))
        ?.status,
    ).toBe(415);
    expect(
      checkRequest(req({ headers: { 'content-length': '2', 'content-type': 'application/json' } })),
    ).toBeNull();
  });

  it('lee JSON con cuidado', async () => {
    expect(await readJsonBody(req({ body: '' }))).toEqual({});
    expect(await readJsonBody(req({ body: '{"a":1}' }))).toEqual({ a: 1 });
    expect(isGuardError(await readJsonBody(req({ body: '[1,2]' })))).toBe(true);
    expect(isGuardError(await readJsonBody(req({ body: '{roto' })))).toBe(true);
    expect(isGuardError(await readJsonBody(req({ body: 'x'.repeat(MAX_BODY_BYTES + 1) })))).toBe(
      true,
    );
  });

  it('IP de quien llama (primer valor) y llaves de conteo sin IP en claro', async () => {
    const h = new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' });
    expect(clientIp(h)).toBe('203.0.113.7');
    expect(clientIp(new Headers())).toBeNull();
    const keys = await rateLimitKeys('banxico-fx', '203.0.113.7', 'u1');
    expect(keys).toEqual([`banxico-fx:ip:${await sha256Hex('203.0.113.7')}`, 'banxico-fx:u:u1']);
    expect(keys.join()).not.toContain('203.0.113.7');
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
