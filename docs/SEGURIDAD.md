# Seguridad de STABL

Revisión del 26/12/2026, antes de lanzar. El repo es público: **nada secreto vive en el código**.
La app solo lleva llaves públicas por diseño (URL y anon key de Supabase, site key de
Turnstile, DSN de Sentry, llave de PostHog). Los datos los protege la base (RLS).

## Qué protege a la app hoy

| Protección | Dónde | Estado |
| --- | --- | --- |
| RLS en todas las tablas: cada quien ve y cambia solo lo suyo | Base | ✅ probado (25 pruebas de integración) |
| Finanzas compartidas: solo miembros; nadie cambia grupo, autor ni creador | Base | ✅ probado |
| Invitaciones de grupo: un uso, vencen en 7 días, 10 caracteres al azar (~50 bits), solo se guarda el hash | Base | ✅ probado |
| Límite de intentos para entrar a un grupo (10 cada 15 min por persona, 30 por IP) y registro | Base | ✅ probado |
| Límite de peticiones en funciones sensibles (crear grupo, invitar, borrar cuenta) por persona e IP | Base | ✅ |
| Edge Function `banxico-fx`: solo POST, solo con el secreto del cron (Vault), 10 por hora por IP | Edge | ✅ en código · falta desplegar (ver "Pendiente") |
| Verificación en dos pasos (TOTP) opcional; con ella activa, la base no responde sin el código | App + Base | ✅ probado |
| Registro de actividad sensible (inicio de sesión, contraseña, correo, 2FA, borrar cuenta, PIN, límites), sin montos ni IPs | Base | ✅ probado |
| Cerrar sesión en todos los dispositivos | App | ✅ probado |
| Borrar cuenta: solo la propia (usa la sesión, no recibe parámetros) | Base | ✅ probado |
| Sesión guardada solo en el llavero del teléfono (Keychain / Keystore) | App | ✅ |
| PIN: 5 intentos fallidos cierran la sesión (el conteo sobrevive a cerrar la app) | App | ✅ |
| Contenido oculto en la vista de apps abiertas (iOS: desenfoque; Android: FLAG_SECURE) | App | ✅ |
| CAPTCHA invisible (Cloudflare Turnstile) en registro, login y recuperar contraseña | App | ✅ código listo · falta configurar (tú) |
| Recuperar contraseña con código (no revela si el correo tiene cuenta) | App | ✅ código listo · falta la plantilla del correo (tú) |
| Sin montos, correos ni nombres en logs, PostHog ni Sentry | App | ✅ (filtro + `sendDefaultPii: false`) |
| Alertas de picos (Sentry): `seguridad:auth_limite`, `seguridad:captcha_fallo`, `seguridad:pin_bloqueo` | App | ✅ código listo · falta crear la alerta (tú) |

Las funciones con permisos especiales (SECURITY DEFINER) viven en el esquema `private`, que no
está expuesto en la API. En `public` solo quedan funciones normales que las llaman.

## Qué encontramos y qué tan grave era

| # | Hallazgo | Gravedad | Estado |
| --- | --- | --- | --- |
| 1 | Invitaciones de grupo **permanentes y reutilizables**: quien tuviera el código (un mensaje reenviado, una captura) entraba al grupo cuando quisiera y veía todo. Además, intentos ilimitados. | **Alta** | ✅ Corregido |
| 2 | Un miembro podía cambiar el **creador** de un grupo y el **autor** de un gasto compartido (o moverlo de grupo) desde la API. | Media | ✅ Corregido |
| 3 | La Edge Function `banxico-fx` respondía a **cualquiera con la anon key** (que es pública). No exponía datos, pero alguien podía gastar tu cuota de Banxico y de funciones. | Media | ✅ Corregido en código · falta desplegar |
| 4 | La sesión se guardaba en **AsyncStorage sin cifrar**. | Media | ✅ Ahora en el llavero (se migra sola) |
| 5 | **PIN con intentos ilimitados** (solo pedía el correo después de 3). | Media | ✅ 5 intentos y cierra sesión |
| 6 | En la nube la contraseña mínima es **6** (la app pide 8, pero la API acepta 6). | Media | ⏳ Tú (Supabase → Auth) |
| 7 | La base aceptaba conexiones **sin cifrar** (SSL no obligatorio) desde cualquier IP. | Media | ⏳ Tú (un comando, ver abajo) |
| 8 | Función de Supabase `rls_auto_enable()` ejecutable por `anon`. Es la que activa RLS sola en tablas nuevas; llamarla desde la API falla, pero no debe estar abierta. | Baja | ✅ Se quitó el permiso |
| 9 | Contraseñas filtradas sin revisar (HaveIBeenPwned). | Baja | ⏳ Tú (requiere plan Pro de Supabase) |
| 10 | No había forma de recuperar la contraseña. | Baja | ✅ Pantalla nueva |
| 11 | El caché de datos (lo que se ve sin internet) vive en AsyncStorage. iOS y Android lo guardan cifrado mientras el teléfono está bloqueado y ninguna otra app puede leerlo. | Baja | Aceptado (ver DECISIONES 230) |
| 12 | `npm audit`: 1 crítica y 6 altas, todas en herramientas de desarrollo o en partes que la app no usa con datos de fuera. | Baja | Aceptado (ver abajo) |

**Llaves en el historial de git**: se revisaron los 68 commits con gitleaks y con búsquedas
propias (llaves de Supabase, JWT, PostHog, Sentry, Banxico y llaves privadas). **No hay ninguna
llave.** Solo hay contraseñas de usuarios de prueba que existen en la base local. La
`service_role` key no aparece en el código ni en la app: solo la usa la Edge Function en el
servidor, donde Supabase la pone sola.

### npm audit

`npm audit fix` sin `--force` no arregla nada. Con `--force` bajaría Expo a la 52 y
react-native-svg a la 10, y eso rompe la app. Por eso se revisó cada falla:

- **cross-spawn (crítica)**: solo pasa en Windows y solo en herramientas de compilación. No va dentro de la app.
- **parse5 y jsdom (altas)**: solo se usan para correr pruebas.
- **css-select y domutils (altas)**: dentro de react-native-svg, sirven para leer SVG con CSS. La app solo dibuja SVG propios y el QR de Supabase.
- **Moderadas** (glob, minimatch, @jest/*): herramientas de desarrollo.

Se vuelve a revisar cuando Expo saque la siguiente versión.

## Plan de respuesta (si algo pasa)

### Se filtró una llave

1. **Identifica cuál.** Solo la `service_role` (o `sb_secret_`), el token de Banxico, las llaves
   de Turnstile secretas, el token de Expo o el de GitHub son secretos de verdad. La anon key,
   la site key de Turnstile, el DSN de Sentry y la llave de PostHog son públicas por diseño.
2. **Cámbiala en el momento** (antes de investigar):
   - `service_role` / secret key: Supabase → Project Settings → API Keys → crea una llave secreta nueva y borra la vieja. Si usas las llaves JWT viejas, entra a JWT Keys → "Rotate". Ojo: rotar el JWT cierra todas las sesiones.
   - Token de Banxico: pide uno nuevo en el SIE de Banxico y guárdalo con `npx supabase secrets set BANXICO_TOKEN=...`. Escríbelo tú, sin mostrarlo en pantalla compartida.
   - Secreto del cron: `select vault.update_secret((select id from vault.secrets where name='banxico_cron_secret'), encode(extensions.gen_random_bytes(32),'hex'));` en el SQL Editor.
   - Turnstile: Cloudflare → Turnstile → tu sitio → Rotate secret key, y pega la nueva en Supabase → Auth → Bot and Abuse Protection.
   - Expo o GitHub: revoca el token en su página de tokens y crea otro.
3. **Si estaba en git**, bórrala del código, haz commit y cámbiala de todos modos: el historial es público y ya se considera vista.
4. **Revisa** Supabase → Logs (API y Auth) de las últimas 48 horas: picos de peticiones, IPs raras o borrados masivos.
5. **Anota** en este archivo qué pasó, cuándo y qué se cambió.

### Acceso raro a una cuenta (alguien reporta movimientos o inicios que no reconoce)

1. La persona entra a **Ajustes → Seguridad**, revisa "Actividad reciente", cambia su contraseña y toca **"Cerrar sesión en todos los dispositivos"**. Si no puede entrar, usa "¿Olvidaste tu contraseña?".
2. Recomiéndale activar la **verificación en dos pasos**.
3. Si no puede hacerlo sola: Supabase → Authentication → Users → busca el usuario → "Sign out user" (cierra todas sus sesiones). Si hace falta, también "Send password recovery".
4. Revisa en el SQL Editor su registro: `select event, detail, created_at from security_events where user_id = '<id>' order by created_at desc;`.

### Muchos intentos o ataque en curso

1. Supabase → Auth → Rate Limits: baja los límites (por ejemplo, inicio de sesión a 10 cada 5 minutos).
2. Si viene de pocas IPs: `npx supabase network-bans` (bloquea IPs en la base) o restringe la base a tus IPs con `npx supabase network-restrictions`.
3. Si todavía no está, activa el CAPTCHA (ver abajo).
4. Revisa el registro: `select event, detail, count(*) from security_events where created_at > now() - interval '1 hour' group by 1, 2;`.

## Lo que tienes que hacer tú (paso a paso)

### 1. Verificación en dos pasos en tus cuentas (15 min)

Usa una app de autenticación (Google Authenticator, 1Password o Authy). Guarda los códigos de respaldo en un lugar seguro.

- **GitHub**: Settings → Password and authentication → Two-factor authentication → Enable.
- **Supabase**: avatar → Account preferences → Multi-factor authentication → Add new app.
- **Expo**: expo.dev → avatar → Account settings → Security → Two-factor authentication.
- **Google Cloud** (usa tu cuenta de Google): myaccount.google.com → Seguridad → Verificación en 2 pasos.
- **Correo del proyecto**: si es Gmail, igual que arriba. Si es otro proveedor, búscalo en su seguridad. Este es el más importante: con el correo se recuperan todas las demás.
- **Cloudflare** (cuando crees la cuenta): My Profile → Authentication → Two-Factor Authentication.

### 2. GitHub (10 min)

En el repo → Settings:

- **Code security** → activa *Secret scanning*, *Push protection* (bloquea un push con llaves), *Dependabot alerts* y *Dependabot security updates*.
- **Branches** → Add branch ruleset (o "Add rule") para `main`: activa *Restrict deletions*, *Block force pushes* y *Require a pull request before merging*. Esta última, solo si vas a trabajar con PRs; si haces push directo, déjala apagada.

### 3. Supabase → Authentication (10 min)

- **Sign In / Providers → Email**: deja prendido *Confirm email* (ya lo está). Prende *Secure password change*.
- **Policies / Passwords**: *Minimum password length* = **8**. *Password requirements*: letras y números. *Leaked password protection*: prende si tienes plan Pro (en el gratis no aparece).
- **Rate Limits**: los de hoy ya están activos (30 inicios de sesión o registros cada 5 min por IP; 30 verificaciones). Para lanzar te recomiendo inicio de sesión y registro en **15**.
- **Emails → Reset Password**: asunto *Tu código para recuperar la contraseña*. En el cuerpo pega el contenido de `supabase/templates/recuperar.html`. **Sin esto, la recuperación no manda el código.**
- **Emails → Security notifications** (si aparece): prende *Password changed*, *Email address changed* y *MFA method added/removed*.
- **Multi-Factor**: TOTP ya está prendido. No lo apagues.

### 4. Base de datos (2 min)

En la terminal, desde la carpeta del proyecto:

```bash
npx supabase ssl-enforcement update --enable-db-ssl-enforcement --experimental
```

La base se reinicia unos segundos. Después solo acepta conexiones cifradas. La app no cambia porque ya usa HTTPS.

**Qué más se puede restringir en el plan gratis:**

- **Restricciones de red**: `npx supabase network-restrictions update --db-allow-cidr <tu IP>/32 --experimental`. Así solo tu IP entra directo a Postgres. La app no se afecta porque usa la API, no Postgres directo. Ojo: si tu IP cambia, actualízala.
- **Bloqueo de IPs**: `npx supabase network-bans` lista y quita IPs bloqueadas.
- **Data API**: en Project Settings → Data API deja expuestos solo `public` y `graphql_public` (así está).
- **Contraseña de la base**: que sea larga y única. Cámbiala en Database → Settings si alguna vez la compartiste.
- En el plan gratis **no** hay log drains, alertas personalizadas ni protección contra contraseñas filtradas: todo eso es del plan Pro.

### 5. Cloudflare Turnstile (10 min)

1. Crea una cuenta en dash.cloudflare.com, o entra si ya tienes. No necesitas tener un dominio en Cloudflare.
2. Menú → **Turnstile** → *Add widget*.
3. Nombre: `STABL`. Hostname: **`stabl.mx`**. Debe ser igual a `EXPO_PUBLIC_TURNSTILE_HOST`. Si prefieres otro, cambia los dos.
4. Widget mode: **Invisible**. Crea.
5. Copia la **Site key**, que es pública: en EAS → proyecto → Environment variables (preview) agrega `EXPO_PUBLIC_TURNSTILE_SITE_KEY` con ese valor, visibilidad *Plain text*. Para pruebas locales, también en tu `.env`.
6. **Publica la app** (`npm run publicar`) y ábrela en Expo Go para que tome la llave.
7. **Después**, ve a Supabase → Authentication → **Bot and Abuse Protection** → *Enable CAPTCHA protection* → Provider: Turnstile → pega la **Secret key**.

> **El orden importa.** Si prendes el CAPTCHA en Supabase antes de que la app tenga la site key, nadie podrá entrar ni registrarse. Para regresar, apágalo en el mismo lugar. Google login no usa CAPTCHA.

### 6. Alertas por correo (15 min)

- **Supabase** (plan gratis): no permite alertas por picos de logins. Lo que sí llega solo son los correos de uso y cuotas, y el bloqueo automático por límites. Para ver picos: Logs → Auth → filtra `status: 429`, o en el SQL Editor la consulta de "Muchos intentos". En el plan Pro puedes mandar logs a otro servicio con alertas.
- **Sentry** (cuando tengas el DSN, ver `docs/ANALITICA_Y_ERRORES.md`): Alerts → Create Alert → *Issues* → condición *"The issue is seen more than 20 times in 1 hour"*, filtro `seguridad:*` (por la etiqueta `seguridad`), acción *Send an email*. Crea otra regla de errores: *"A new issue is created"* → email.
- **GitHub**: con Dependabot prendido te llegan correos de librerías con fallas.

### 7. Linode

No encontré nada del proyecto que use un Linode: ni en el código, ni en el historial, ni en la configuración. La app usa solo Supabase, EAS (Expo), PostHog y Sentry.

**Si no lo usas para nada más, apágalo:**

1. cloud.linode.com → Linodes → tu servidor.
2. Si tiene algo que quieras, saca una copia antes (Backups → Take a snapshot, o descarga los archivos).
3. Menú "…" → **Delete**. Solo apagarlo (*Power Off*) **sigue cobrando**.
4. Revisa también Volumes, NodeBalancers y Domains por si quedó algo.

**Si sí lo usas, protégelo** (Ubuntu o Debian):

```bash
# 1) Actualizaciones automáticas de seguridad
sudo apt update && sudo apt upgrade -y
sudo apt install -y unattended-upgrades && sudo dpkg-reconfigure -plow unattended-upgrades

# 2) Usuario propio con llave SSH (desde tu computadora: ssh-copy-id usuario@IP)
sudo adduser stabl && sudo usermod -aG sudo stabl

# 3) SSH solo con llave y sin root: en /etc/ssh/sshd_config pon
#    PasswordAuthentication no
#    PermitRootLogin no
#    KbdInteractiveAuthentication no
sudo systemctl restart ssh   # antes, prueba en otra terminal que tu llave entra

# 4) Firewall: solo SSH (y web si sirves algo)
sudo ufw default deny incoming && sudo ufw default allow outgoing
sudo ufw allow OpenSSH        # agrega 'sudo ufw allow 443' solo si sirves HTTPS
sudo ufw enable

# 5) fail2ban (bloquea IPs que adivinan contraseñas)
sudo apt install -y fail2ban && sudo systemctl enable --now fail2ban
```

Además, en cloud.linode.com → Firewalls crea un firewall de Linode con las mismas reglas y asígnalo al servidor.

## Pendiente

- **Desplegar `banxico-fx`**: `npx supabase functions deploy banxico-fx` (pide confirmación). Mientras tanto la función vieja sigue funcionando con el cron; la nueva solo acepta el secreto que el cron ya manda.
- Todo lo de "Lo que tienes que hacer tú".
- El CAPTCHA no corre en la versión web: la app es para Expo Go y la web solo se usa para pruebas.
