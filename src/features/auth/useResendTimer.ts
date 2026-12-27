import { useCallback, useEffect, useState } from 'react';

import { resendWait } from './otp';

/** Cuenta regresiva para "Reenviar código". `markSent()` cada vez que sale un correo. */
export function useResendTimer(initialSentAt: number | null) {
  const [sentAt, setSentAt] = useState<number | null>(initialSentAt);
  const [now, setNow] = useState(() => Date.now());
  const wait = resendWait(sentAt, now);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [wait]);

  const markSent = useCallback(() => {
    const t = Date.now();
    setSentAt(t);
    setNow(t);
  }, []);

  return { sentAt, wait, markSent };
}
