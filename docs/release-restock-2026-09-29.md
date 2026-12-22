# Publicación de reposición Android — 29 septiembre 2026

## Publicación verificada

- Vercel: `dpl_2cCGfw8RhU7hwrfr6uTNULqmFjmD`, estado Ready. Alias:
  https://www.adriego.shop, https://adriego.shop y https://adriego.vercel.app.
- Android: canal/rama `production`, grupo OTA
  `fd9f037f-2b8b-4f32-b663-d0f5623d1083`, actualización
  `01a0f05f-7c86-7625-9032-ecfb7f7cf675`.
- Fingerprint `fe3154a139c9ab50ae1b042b76692a6febc78634`: coincide con el APK
  1.1.0 / código 2 instalado por la familia. No se alteró configuración nativa.
- El endpoint real OTA devuelve 200 con ese ID y 46 assets para ese runtime;
  devuelve 204 sin código para uno incompatible. Se subió solo un bundle,
  sin assets nuevos. No se generó ni se cobró una nueva compilación APK.

## Pruebas y alcance

`npm test` Android terminó correctamente. Incluye reposición por lote, precios
acordados POS, conflictos, autenticación, recuperación de respuestas perdidas
y callbacks reales con controles simulados. No son pruebas visuales nativas.

`npm run check:release` web terminó con 84 archivos, 530 pruebas, cero archivos
fallidos y build correcto. ESLint: cero errores, 411 advertencias; esto no
equivale a una auditoría de seguridad sin hallazgos. Se reparó la preparación
innecesaria de dependencias de una prueba SSR que agotaba tiempo. La prueba
antigua de pedidos ahora verifica el contrato vigente: Cancelado es terminal,
reintentar no vuelve a reservar stock y un checkout nuevo tiene otro ID.
No se relajó la máquina de estados para hacer pasar la prueba.

Consultas públicas en producción: catálogo y estado de sincronización responden
correctamente, ambos con versión 5859. POST sin sesión a admin-push: 401;
reposiciones sin sesión/CSRF: 403. No se creó ningún pedido ni movimiento real.
El guardado autenticado completo en producción, la recepción en el teléfono,
teclado y gestos físicos todavía requieren validación con un dispositivo.

## Cuotas visibles, sin contratar planes

Vercel Hobby, panel del equipo vinculado, últimos 30 días:

| Recurso | Consumido | Incluido mostrado |
| --- | ---: | ---: |
| Fast Data Transfer | 1,81 GB | 100 GB |
| Fast Origin Transfer | 2,1 GB | 10 GB |
| CDN Requests | 39 K | 1 M |
| Function Invocations | 16 K | 1 M |
| Fluid Active CPU | 18 min 4 s | 4 h |
| Fluid Provisioned Memory | 1,1 GB-h | 360 GB-h |

El código tenía 13 funciones. Se trasladó el handler de notificaciones a
`api/_lib/adminPush.js`, con despacho desde admin-session y rewrite que mantiene
la URL original. Vercel desplegó doce funciones; pruebas comprueban el límite,
registro con Bearer, rechazo sin sesión, rotación y logout. No se deshabilitaron
notificaciones ni se activó Observability Plus. Vite solo admite la revisión
limitada aceptada por el usuario, no el análisis avanzado de rutas de la skill.

ImageKit, cuenta con endpoint `https://ik.imagekit.io/adriegostore`, coincide
con las imágenes del catálogo público. Plan activo Forever free, periodo
1–29 septiembre 2026:

| Recurso | Consumido | Límite mostrado |
| --- | ---: | ---: |
| Bandwidth | 86,89 MB | 20 GB/mes |
| DAM storage | 12,71 MB | 3 GB |
| Video units | 30 | 500/mes |
| Extension units | 0 | 650/mes |

El panel también registra 20 errores históricos de entrega (0,89% de solicitudes).
Sus causas individuales no se verificaron; no se afirma ausencia total de errores
históricos en ImageKit. No se realizaron cambios de plan, borrados ni purgas.

Las cifras son una instantánea, no garantizan consumo futuro ni cubren cuotas
internas de Redis/Upstash que el panel de Vercel no mostró. La reposición usa
una consulta de capacidad, un POST por lote y una recarga de catálogo, no una
petición por casilla ni subidas de imágenes. Lotes: máximo 100 variantes y
1–999 unidades por variante. Recibos de recuperación: hasta 1000 activos,
retenidos al menos 15 días; historial visible de movimientos limitado a 80.

## Cómo recibirla

Guardar cualquier borrador. Abrir la app con internet para descargar, cerrarla
completamente desde aplicaciones recientes y volver a abrir. El módulo OTA
no reinicia automáticamente una venta o edición. No desinstalar ni borrar datos.

Publicación: https://expo.dev/accounts/adriego-store/projects/adriego-admin/updates/fd9f037f-2b8b-4f32-b663-d0f5623d1083
Referencia del límite de funciones: https://vercel.com/docs/functions/runtimes
