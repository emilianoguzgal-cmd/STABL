import { loginSchema, signupSchema } from '../schemas';

jest.mock('@/lib/supabase/client', () => ({ supabase: {} }));
// eslint-disable-next-line import/first
import { authErrorMessage } from '../AuthProvider';

describe('auth', () => {
  it('valida el login', () => {
    expect(loginSchema.safeParse({ email: 'a@b.mx', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false);
  });

  it('valida el registro: mínimo 8 y contraseñas iguales', () => {
    const ok = { name: 'Ana', email: 'a@b.mx', password: '12345678', confirm: '12345678' };
    expect(signupSchema.safeParse(ok).success).toBe(true);
    expect(signupSchema.safeParse({ ...ok, password: '123', confirm: '123' }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, confirm: '87654321' }).success).toBe(false);
  });

  it('mensajes amables', () => {
    expect(authErrorMessage('Invalid login credentials')).toBe('Correo o contraseña incorrectos.');
    expect(authErrorMessage('User already registered')).toContain('ya tiene cuenta');
    expect(
      authErrorMessage('captcha protection: request disallowed (invalid-input-response)'),
    ).toBe('No pudimos verificar que eres tú. Intenta de nuevo.');
    expect(authErrorMessage('Request rate limit reached')).toContain('Demasiados intentos');
    expect(
      authErrorMessage('For security purposes, you can only request this after 42 seconds.'),
    ).toContain('Demasiados intentos');
    expect(authErrorMessage('Email not confirmed')).toContain('Confirma tu correo');
    expect(
      authErrorMessage(
        'Password is known to be weak and easy to guess, please choose a different one.',
      ),
    ).toContain('filtraciones');
  });
});
