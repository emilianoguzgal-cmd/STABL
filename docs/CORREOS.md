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

## Estado en la nube (27/12/2026)

Hecho con el CLI (`supabase config push`, revisado antes con `config diff`; solo cambiaron estos valores):

- **Site URL**: `https://stabl.expo.app` (antes `http://localhost:3000`, por eso el link llevaba a una página que no existe).
- **Redirect URLs**: `https://stabl.expo.app/**` y `stabl://**`.
- **Largo del código**: 6 (antes 8). Vence en 1 hora.

**Falta: las plantillas.** Supabase no deja cambiar plantillas en el plan gratis con su correo
de prueba ("Email template modification is not available for free tier projects using the default
email provider"). Hasta que haya un SMTP propio, los correos traen un **botón** en vez del código:

- Confirmar cuenta: el botón confirma y abre stabl.expo.app ("Correo confirmado"). En la app,
  "Ya confirmé con el botón del correo" lleva a entrar con el correo ya escrito.
- Recuperar contraseña: **no funciona** hasta tener las plantillas (el correo no trae código).
- Además, el correo de prueba de Supabase solo manda unos pocos correos por hora: no sirve para lanzar.

## Lo que tienes que hacer tú: SMTP propio (15 min, gratis)

1. Crea una cuenta en un servicio de correo:
   - **Resend** (resend.com, 3,000 correos al mes gratis) si tienes un dominio (por ejemplo stabl.mx):
     *Domains → Add domain* y copia los registros DNS que te da. Luego *API Keys → Create*.
   - **Brevo** (brevo.com, 300 al día gratis) si no tienes dominio: *Senders → Add sender* con tu correo
     y confírmalo. Luego *SMTP & API → SMTP* para ver usuario y llave.
2. En Supabase → **Project Settings → Authentication → SMTP Settings** → *Enable custom SMTP*:
   - Resend: host `smtp.resend.com`, puerto `587`, usuario `resend`, contraseña = la API key.
   - Brevo: host `smtp-relay.brevo.com`, puerto `587`, usuario y contraseña de su página SMTP.
   - **Sender email**: el correo o dominio que verificaste (por ejemplo `hola@stabl.mx`).
     **Sender name**: `STABL`.
   - Guarda.
3. Dime "listo" y subo las dos plantillas con el CLI. O pégalas tú en **Authentication → Emails →
   Templates**:
   - **Confirm signup**: asunto `Tu código de STABL`; cuerpo = `supabase/templates/confirmar.html`.
   - **Reset Password**: asunto `Tu código para recuperar la contraseña`; cuerpo =
     `supabase/templates/recuperar.html`.

Para revisar: crea una cuenta con un correo tuyo. Debe llegar "Tu código de STABL es: 123456"
sin ningún link.
