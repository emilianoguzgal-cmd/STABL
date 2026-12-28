# Avance del MVP

| Fase                                                 | Estado |
| ---------------------------------------------------- | ------ |
| 1. Setup                                             | ✅     |
| 2. Base de datos                                     | ✅     |
| 3. Motor financiero (108 pruebas)                    | ✅     |
| 4. Auth y rutas protegidas                           | ✅     |
| 5. Onboarding (5 pasos)                              | ✅     |
| 6. Plantillas, grupos, categorías y suscripciones    | ✅     |
| 7. Periodos y cierre idempotente                     | ✅     |
| 8. Inicio y ajuste de saldo                          | ✅     |
| 9. Registro rápido                                   | ✅     |
| 10. Metas                                            | ✅     |
| 11. Historial con insights                           | ✅     |
| 12. Seguridad y cuenta                               | ✅     |
| 13. Notificaciones, revisión semanal y celebraciones | ✅     |
| 14. Analítica (PostHog)                              | ✅     |

## Bloqueos (más de 3 intentos)

_Ninguno por ahora._

# Funciones Pro

| Sección                                                                | Estado                                                          |
| ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1. Sistema de planes                                                   | ✅                                                              |
| 2. Login con Google                                                    | ✅ código listo · falta configurar Google Cloud y Supabase (tú) |
| 3. Tarjetas de crédito y MSI (31 pruebas del motor + 3 de integración) | ✅                                                              |
| 4. ¿Me alcanza? y proyección (16 pruebas)                              | ✅                                                              |
| 5. Gastos anuales y aguinaldo/PTU (16 pruebas + 3 de integración)      | ✅                                                              |
| 6. Metas ilimitadas y análisis (10 pruebas)                            | ✅                                                              |
| 7. Multimoneda (9 pruebas + 3 de integración)                          | ✅ Banxico funcionando en la nube (24/12/2026)                  |
| 8. Exportar y personalización (15 pruebas)                             | ✅                                                              |

## Lo que tienes que hacer tú

### Login con Google

Sigue [docs/GOOGLE_LOGIN.md](GOOGLE_LOGIN.md): crear el cliente OAuth en Google Cloud, pegar Client ID y Secret en
Supabase → Authentication → Providers → Google, y agregar `exp://**` y `stabl://**` en Redirect URLs.
El botón aparece solo cuando Google ya está activado.

# Paquete 3

| Sección                                                                                                       | Estado                                                               |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 0. Ajustes rápidos                                                                                            | ✅ 1 meta gratis · Banxico guarda dólar y euro a diario              |
| 1. Modo sin internet (17 pruebas + 3 de integración)                                                          | ✅                                                                   |
| 2. Buscar y filtrar en Historial (14 pruebas)                                                                 | ✅                                                                   |
| 3. Alertas de presupuesto (11 pruebas + 4 del plan de avisos)                                                 | ✅                                                                   |
| 4. Préstamos personales (14 pruebas de lógica + 3 contra la base, incluida RLS)                               | ✅                                                                   |
| 5. Finanzas compartidas (18 pruebas de lógica + 6 contra la base con RLS y 3 cuentas; tiempo real probado)    | ✅                                                                   |
| 6. Guía de la primera vez (6 pruebas; probada en web: avanzar, saltar, una sola vez, ver otra vez)            | ✅                                                                   |
| 7. Guía de Pro (3 pruebas; probada en web: se abre al simular Pro, Probar, Salir, ver otra vez)               | ✅                                                                   |
| 8. Accesibilidad (lista por pantalla en docs/ACCESIBILIDAD.md; 256 pruebas de contraste + montos en palabras) | ✅                                                                   |
| 9. Analítica y errores (offline_sync, search_used, budget_alert + Sentry con limpieza de datos; 6 pruebas)    | ✅ código listo · faltan la llave de PostHog y el DSN de Sentry (tú) |

## Lo que tienes que hacer tú (Paquete 3)

- **PostHog**: crea la llave y ponla en `.env` y en expo.dev (entorno preview). Pasos en [docs/ANALITICA_Y_ERRORES.md](ANALITICA_Y_ERRORES.md).
- **Sentry**: crea la cuenta gratis, el proyecto React Native y copia el DSN a los mismos dos lugares. Mismo documento.
- Después: `npm run publicar`, o pídemelo.

## Guías: spotlight nuevo y cobertura completa (26/12/2026)

| Cambio                                                                                                       | Estado                                          |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Spotlight: hueco con la forma del elemento, anillo de luz, flecha, transición suave (7 pruebas de geometría) | ✅ probado en web: claro, oscuro y letra grande |
| Guías para todas las pantallas y funciones (21 + guía de Pro; tabla en docs/GUIAS.md)                        | ✅                                              |
| Pesos enteros en sugerencias ("Aparta $885", no "$884.62")                                                   | ✅                                              |

## Seguridad antes de lanzar (26/12/2026)

Revisión completa y protecciones activas. Detalle, gravedad y plan de respuesta en `docs/SEGURIDAD.md`.

- **Revisión**: RLS en todas las tablas y funciones, con 25 pruebas de integración nuevas (leer, crear, editar y borrar de otra persona; compartidas; préstamos; anon; funciones internas). El Security Advisor de la nube quedó en 1 aviso (contraseñas filtradas, requiere plan Pro). gitleaks revisó 68 commits: sin llaves. npm audit revisado.
- **Corregido**: invitaciones de un uso que vencen en 7 días, con 10 caracteres y límite de intentos; creador y autor ya no se pueden cambiar; `banxico-fx` exige el secreto del cron y tiene límite por IP; la sesión está en el llavero; el contenido se tapa en la vista de apps abiertas; el PIN cierra la sesión a los 5 intentos; se agregaron índices.
- **Nuevo**: verificación en dos pasos (TOTP, Ajustes → Seguridad) exigida por la base; registro de actividad; cerrar sesión en todos los dispositivos; cambiar contraseña; recuperar contraseña con código; CAPTCHA invisible (Turnstile) listo.
- **En la nube**: migración `20261226000001_seguridad` aplicada; secreto del cron creado en Vault; limpieza diaria programada.
- **Pruebas**: 656 unitarias y 52 de integración (25 nuevas de seguridad).

### Lo que tienes que hacer tú (Seguridad)

Paso a paso en `docs/SEGURIDAD.md` → "Lo que tienes que hacer tú":

1. 2FA en GitHub, Supabase, Expo, Google y el correo del proyecto.
2. GitHub: secret scanning, push protection, Dependabot y reglas de `main`.
3. Supabase Auth: contraseña mínima 8 (hoy es 6 en la nube), _Secure password change_, límites en 15 y **plantilla del correo "Reset Password"** con el código (sin ella, recuperar no funciona).
4. SSL obligatorio: `npx supabase ssl-enforcement update --enable-db-ssl-enforcement --experimental`.
5. Turnstile: crear el widget, poner la site key en EAS, publicar y **después** la llave secreta en Supabase.
6. Alertas en Sentry (`seguridad:*`).
7. Linode: no se usa para STABL. Bórralo si no lo usas para otra cosa.
8. Desplegar `banxico-fx`: `npx supabase functions deploy banxico-fx` (se bloqueó por permisos; la función vieja sigue funcionando).

## Correos con código de 6 números (27/12/2026)

- **Problema**: el correo de confirmación llevaba a `localhost` (Site URL sin configurar en la nube).
- **Confirmar cuenta**: después de registrarse, la app abre "Revisa tu correo" con 6 casillas, "Reenviar código" (espera de 60 s) y "Cambiar correo". Con el código correcto la cuenta queda confirmada y sigue al onboarding. Avisos claros si el código está mal o caducó. Si alguien entra sin haber confirmado, también llega a esta pantalla.
- **Recuperar contraseña**: correo → código de 6 números → pantalla de contraseña nueva.
- **Plantillas**: `supabase/templates/confirmar.html` y `recuperar.html` ("Tu código de STABL es: 123456", sin links).
- **Respaldo**: https://stabl.expo.app ("Correo confirmado. Ya puedes regresar a la app"), publicada con EAS Hosting (`npm run hosting:publicar`).
- **Pruebas**: 660 unitarias y 55 de integración (3 nuevas que leen el correo real de Supabase local); flujo completo en la app web: registro → código mal → código bien → onboarding; recuperar con código mal y bien; entrar sin confirmar; reenviar; cambiar correo.

- **En la nube (CLI)**: Site URL `https://stabl.expo.app`, Redirect URLs y código de 6. Las plantillas no se pudieron subir: el plan gratis no deja cambiarlas con el correo de prueba de Supabase. Mientras tanto el correo trae un botón que confirma y lleva a stabl.expo.app; la app tiene "Ya confirmé con el botón del correo".

- **28/12/2026**: SMTP propio (Brevo) configurado y plantillas con código subidas con el CLI. Recuperar contraseña ya funciona en la nube.

### Lo que tienes que hacer tú (Correos)

Probar en el iPhone: crea una cuenta con un correo tuyo y revisa que llegue "Tu código de STABL es: …" sin links (busca también en spam la primera vez). Después prueba "¿Olvidaste tu contraseña?".

## Login con Google (28/12/2026)

- Configurado por ti en Google Cloud y Supabase. Revisado: proveedor activo, Redirect URLs (`exp://**`, `stabl://**`), Google acepta el cliente y la callback, el botón abre Google en la web sin errores.
- Falta solo la prueba final en el iPhone con tu cuenta (docs/GOOGLE_LOGIN.md → "Probar en Expo Go"). Mientras la app de Google esté en "Prueba", solo entran los usuarios de prueba.

## Analítica y errores conectados (28/12/2026)

- PostHog conectado y en la actualización publicada; también en expo.dev (preview). Evento de prueba `prueba_conexion` enviado. Sin ubicación por IP (`disableGeoip`).
- Revisado: los 19 `track()` solo mandan tipos, conteos y sí/no; el filtro borra propiedades con nombre de monto o dato personal; Sentry tacha montos y correos (pruebas en `errorScrub`).
- Nuevo: `npm run revisar:llaves` y validación del formato. Una llave mal pegada apaga esa herramienta.
- Sentry conectado con el DSN correcto (error de prueba enviado), en la actualización y en expo.dev (preview).

## Ajustes 4: tarjetas, plan de quincenas, semanal/catorcenal y diseño (28/12/2026)

- ¿Me alcanza? revisa el límite y si el pago de la tarjeta te alcanza. Los $2,631 de Nu son correctos: las dos compras del 28 dic quedaron en Nu.
- Plan de periodos (pantalla "Tus quincenas"), apartado para la próxima quincena y aviso coral en el Home.
- Tarjetas en Home, Por pagar, Próximos pagos y revisión semanal.
- Ingreso semanal y catorcenal (onboarding y Ajustes → Ingreso). Migraciones subidas a producción.
- Registrar gasto: aviso que se va solo, "Nueva" categoría, nombres sin partir, "Diversión".
- Guías: se desplazan hasta el elemento antes de iluminarlo.
- Diseño: pesos enteros, escala de letra corta, encabezado del Home en una línea.
- Pruebas: 690 unitarias y 55 de integración pasan; typecheck y lint limpios.
- Publicado en EAS (preview): 43c8f766.
- Pendiente tuyo: desplegar `banxico-fx` (`npx supabase functions deploy banxico-fx`).
