# Guías de la app

Cada guía sale una sola vez: la primera vez que entras a esa pantalla. Las de funciones Pro salen la primera vez que entras **con Pro activo**. Para verlas otra vez: Ajustes → "Ver guías otra vez" (la guía de Pro: Ajustes → Tu plan Pro).

| Pantalla o función              | Plan   | ¿Tiene guía?                | Pasos      | Dónde sale                                                          |
| ------------------------------- | ------ | --------------------------- | ---------- | ------------------------------------------------------------------- |
| Inicio                          | Gratis | Sí                          | 3          | Inicio                                                              |
| Registro rápido                 | Gratis | Sí                          | 3          | Botón +                                                             |
| Historial                       | Gratis | Sí                          | 4          | Historial (incluye buscar, filtros, periodo y el botón de Análisis) |
| Buscar y filtrar                | Gratis | Sí (dentro de Historial)    | 2 de los 4 | Historial                                                           |
| Análisis                        | Pro    | Sí                          | 3          | Historial → Análisis                                                |
| Metas                           | Gratis | Sí                          | 2          | Metas                                                               |
| Gastos fijos                    | Gratis | Sí (guía de Gastos)         | 3          | Gastos                                                              |
| Recibos variables               | Gratis | Sí                          | 2          | Gastos → Recibos                                                    |
| Presupuestos                    | Gratis | Sí                          | 2          | Gastos → Presupuestos                                               |
| Alertas de presupuesto          | Gratis | Sí (dentro de Presupuestos) | 1 de los 2 | Gastos → Presupuestos                                               |
| Grupos de gastos                | Gratis | Sí                          | 2          | Gastos → Grupos de gastos                                           |
| Suscripciones                   | Gratis | Sí                          | 2          | Gastos → Suscripciones                                              |
| Préstamos                       | Gratis | Sí                          | 2          | Gastos → Préstamos                                                  |
| Finanzas compartidas (lista)    | Gratis | Sí                          | 3          | Gastos → Compartidos                                                |
| Finanzas compartidas (un grupo) | Gratis | Sí                          | 3          | Al abrir un grupo                                                   |
| Ajustes                         | Gratis | Sí                          | 3          | Ajustes                                                             |
| Tarjetas y MSI                  | Pro    | Sí                          | 3          | Gastos → Tarjetas de crédito                                        |
| ¿Me alcanza?                    | Pro    | Sí                          | 2          | Inicio → calculadora                                                |
| Gastos anuales                  | Pro    | Sí                          | 2          | Gastos → Gastos anuales                                             |
| Aguinaldo y PTU                 | Pro    | Sí                          | 2          | Al repartir un ingreso extra                                        |
| Dólares y euros                 | Pro    | Sí                          | 2          | Botón + (después de la guía de registro)                            |
| PDF y Excel                     | Pro    | Sí                          | 2          | Exportar                                                            |
| Temas e íconos                  | Pro    | Sí                          | 3          | Ajustes → Categorías y colores                                      |
| Guía de Pro                     | Pro    | Sí                          | 10         | Al activar Pro                                                      |

Total: 21 guías de pantalla (13 gratis, 8 Pro) y la guía de Pro.

## Cómo se ven

- La pantalla se oscurece y el elemento queda iluminado tal cual es.
- El hueco tiene la misma forma que el elemento (mismo radio de esquinas) y un margen parejo de 4 puntos.
- Alrededor hay un anillo de luz suave en el color de la app (3 trazos tenues, sin borde duro).
- La tarjeta lleva una flecha que apunta al centro del elemento y nunca lo tapa: va abajo si cabe, si no arriba.
- Antes de iluminar, si el elemento no se ve completo (o no queda lugar para la tarjeta), la pantalla se desplaza sola hasta él y se mide otra vez, ya quieta. Así el hueco coincide con la posición real aunque la pantalla tenga scroll.
- Si el elemento es más alto que el espacio libre, la tarjeta va del lado con más espacio, pegada a la orilla.
- El paso "Cambia el color de la app" (Temas) sale centrado a propósito: ese botón está en Ajustes.
- Al pasar de un paso a otro el hueco se mueve suave (0.28 s) y la tarjeta aparece con un fundido. Con "Reducir movimiento" todo cambia directo.
- Modo claro y oscuro con su propio tono de oscuro. Con letra grande la tarjeta crece y se vuelve a acomodar.
- El código está en `src/features/guides/` (textos en `guides.ts`, geometría con pruebas en `spotlight.ts`).
