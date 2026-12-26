/**
 * Protecciones comunes de las Edge Functions (sin dependencias: se prueban con Jest).
 * - Quién llama: secreto del cron o usuario con sesión (se valida en la función).
 * - Datos que llegan: método, tipo y tamaño del cuerpo.
 * - Límite de peticiones: llaves por usuario y por IP (la IP va con hash, nunca en claro).
 */

export const MAX_BODY_BYTES = 4096;

export type GuardError = { status: number; error: string };

/** IP de quien llama (primer valor de x-forwarded-for). */
export function clientIp(headers: Headers): string | null {
  const raw = headers.get('x-forwarded-for') ?? headers.get('cf-connecting-ip') ?? '';
  const first = raw.split(',')[0]?.trim() ?? '';
  return first.length > 0 && first.length <= 64 ? first : null;
}

/** Valida método, tipo y tamaño antes de leer nada. */
export function checkRequest(req: Request, method = 'POST'): GuardError | null {
  if (req.method !== method) return { status: 405, error: 'Método no permitido' };
  const len = Number(req.headers.get('content-length') ?? '0');
  if (!Number.isFinite(len) || len > MAX_BODY_BYTES) {
    return { status: 413, error: 'Petición demasiado grande' };
  }
  const type = req.headers.get('content-type') ?? '';
  if (len > 0 && !type.toLowerCase().startsWith('application/json')) {
    return { status: 415, error: 'Se espera JSON' };
  }
  return null;
}

/** Lee el cuerpo como objeto JSON con tope de tamaño. Vacío → {}. */
export async function readJsonBody(req: Request): Promise<Record<string, unknown> | GuardError> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return { status: 413, error: 'Petición demasiado grande' };
  if (text.trim() === '') return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { status: 400, error: 'Datos inválidos' };
    }
    return parsed as Record<string, unknown>;
  } catch {
    return { status: 400, error: 'Datos inválidos' };
  }
}

export function isGuardError(x: unknown): x is GuardError {
  return !!x && typeof x === 'object' && 'status' in x && 'error' in x;
}

/** SHA-256 en hex (para no guardar IPs en claro). */
export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Llaves de conteo para una función: por IP (con hash) y por usuario si hay. */
export async function rateLimitKeys(
  fn: string,
  ip: string | null,
  userId: string | null,
): Promise<string[]> {
  const keys: string[] = [];
  if (ip) keys.push(`${fn}:ip:${await sha256Hex(ip)}`);
  if (userId) keys.push(`${fn}:u:${userId}`);
  return keys;
}

export const tooMany: GuardError = { status: 429, error: 'Demasiadas peticiones' };
export const unauthorized: GuardError = { status: 401, error: 'No autorizado' };
