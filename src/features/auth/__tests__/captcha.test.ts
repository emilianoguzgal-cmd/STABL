import { isValidSiteKey, parseCaptchaMessage, turnstileHtml } from '../captcha';

describe('CAPTCHA (Turnstile)', () => {
  it('lee el token que manda la WebView', () => {
    expect(parseCaptchaMessage('{"type":"token","token":"abc.123"}')).toEqual({
      type: 'token',
      token: 'abc.123',
    });
    expect(parseCaptchaMessage('{"type":"ready"}')).toEqual({ type: 'ready' });
    expect(parseCaptchaMessage('{"type":"interactive"}')).toEqual({ type: 'interactive' });
    expect(parseCaptchaMessage('{"type":"error","code":110200}')).toEqual({
      type: 'error',
      code: '110200',
    });
  });

  it('ignora mensajes raros o vacíos', () => {
    expect(parseCaptchaMessage('no es json')).toBeNull();
    expect(parseCaptchaMessage('{"type":"token","token":""}')).toBeNull();
    expect(parseCaptchaMessage('{"type":"token","token":5}')).toBeNull();
    expect(parseCaptchaMessage('{"type":"otro"}')).toBeNull();
    expect(parseCaptchaMessage('null')).toBeNull();
  });

  it('la página lleva la site key y solo corre cuando se pide', () => {
    const html = turnstileHtml('0x4AAAAAAABkMYinukE8nzY');
    expect(html).toContain("sitekey:'0x4AAAAAAABkMYinukE8nzY'");
    expect(html).toContain("execution:'execute'");
    expect(html).toContain('challenges.cloudflare.com/turnstile/v0/api.js');
  });

  it('no acepta site keys que podrían inyectar código', () => {
    expect(isValidSiteKey("x'+alert(1)+'")).toBe(false);
    expect(() => turnstileHtml("abc';alert(1);//")).toThrow();
    expect(isValidSiteKey('1x00000000000000000000AA')).toBe(true);
  });
});
