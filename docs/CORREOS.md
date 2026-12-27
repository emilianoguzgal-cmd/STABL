# Correos de STABL: código de 6 números

La app no usa links en los correos: confirmar la cuenta y recuperar la contraseña se hacen
con un código de 6 números que se escribe en la app (funciona igual en Expo Go y en la app final).

| Correo | Plantilla | Pantalla de la app |
|---|---|---|
| Confirmar cuenta | `supabase/templates/confirmar.html` | `src/app/(auth)/verificar.tsx` ("Revisa tu correo") |
| Recuperar contraseña | `supabase/templates/recuperar.html` | `src/app/(auth)/recuperar.tsx` |
| Aviso de contraseña cambiada | `supabase/templates/contrasena_cambiada.html` | — |

- El código vence en 1 hora y sirve una vez. "Reenviar código" espera 60 segundos entre envíos.
- Si alguien abre un link viejo, llega a **https://stabl.expo.app** ("Correo confirmado. Ya puedes
  regresar a la app"). La página está en `hosting/` y se publica con `npm run hosting:publicar`.

## Ajustes en el panel de Supabase (nube)

En https://supabase.com/dashboard → proyecto STABL → **Authentication**:

1. **URL Configuration**
   - **Site URL**: `https://stabl.expo.app`
   - **Redirect URLs** → *Add URL*: `https://stabl.expo.app/**` y `stabl://**`.
     Borra cualquier `localhost` o `127.0.0.1` que aparezca.
2. **Sign In / Providers → Email**
   - *Confirm email*: prendido (ya lo está).
   - **Email OTP Length**: `6` (hoy está en 8: si no lo cambias, el código no cabe en las 6 casillas).
   - *Email OTP Expiration*: `3600` segundos.
3. **Emails → Templates**
   - **Confirm signup**: asunto `Tu código de STABL`. En *Message body* (pestaña *Source*) borra todo
     y pega el contenido de `supabase/templates/confirmar.html`.
   - **Reset Password**: asunto `Tu código para recuperar la contraseña`. Pega el contenido de
     `supabase/templates/recuperar.html`.
   - Guarda cada una con **Save changes**.

Para revisar: crea una cuenta con un correo tuyo. Debe llegar "Tu código de STABL es: 123456"
sin ningún link.
