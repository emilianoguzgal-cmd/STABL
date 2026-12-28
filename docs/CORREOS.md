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

- **SMTP propio**: Brevo (configurado en el panel, 28/12/2026). El límite de correos por hora quedó en 30.
- **Plantillas**: *Confirm signup* y *Reset Password* subidas con el CLI (28/12/2026). Los correos traen
  "Tu código de STABL es: 123456" sin links. Confirmar cuenta y recuperar contraseña funcionan con código.

Para subirlas otra vez después de cambiarlas: `config pull` a una carpeta temporal, copiar
`supabase/templates/`, `config diff` (deben salir solo las plantillas) y `config push`. El SMTP no se
toca: `config pull` no lo trae y `push` no cambia lo que solo existe en la nube.

Si un link viejo llega a stabl.expo.app, la página dice "Correo confirmado", "Este link ya no sirve"
o "Regresa a la app" según el caso. En la app sigue "Ya confirmé con el botón del correo".

Para revisar: crea una cuenta con un correo tuyo. Debe llegar "Tu código de STABL es: 123456"
sin ningún link.
