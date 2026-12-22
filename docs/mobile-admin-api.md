# Contrato de autenticación para Adriego Admin Android

La app móvil usa `Authorization: Bearer <mobileToken>` exclusivamente sobre HTTPS. No envía la cookie admin ni `X-CSRF-Token`; la web conserva su autenticación por cookie y su verificación CSRF sin cambios. El token móvil es aleatorio, revocable y vence según `ADMIN_MOBILE_SESSION_HOURS` (30 días por defecto, máximo 30 días). La cookie web conserva su propia duración de `ADMIN_SESSION_HOURS` (6 horas por defecto). En el almacenamiento del servidor se guarda únicamente el SHA-256 del token. La app debe guardarlo en almacenamiento seguro, nunca en logs ni en almacenamiento web compartido.

## Sesión

- `POST /api/admin-session?action=login` con `Content-Type: application/json`, `X-Client-Type: adriego-admin-android` y cuerpo `{ "identifier": "...", "password": "..." }`. Respuesta: `{ ok, isAdmin, mobileToken, tokenType: "Bearer", session: { username, issuedAt, expiresAt } }`. No genera cookie admin.
- `GET /api/admin-session?action=status` con Bearer devuelve `isAdmin` y `session`; un token inválido devuelve `isAdmin: false`.
- `POST /api/admin-session?action=touch` con Bearer devuelve **un token nuevo** en `mobileToken` y revoca el anterior. La app debe reemplazarlo de forma atómica en su almacenamiento seguro.
- `POST /api/admin-session?action=logout` con Bearer revoca el token. Después debe eliminarse también del dispositivo.
- Una cabecera `Authorization` inválida nunca permite recurrir a una cookie admin presente en la misma petición.
- `POST /api/admin-push` con Bearer registra o retira el token Expo del dispositivo mediante `{ action: "register" | "unregister", token }`. El registro queda vinculado al hash de la sesión móvil; al cerrar sesión se retira para no seguir notificando a un teléfono desconectado.

## Datos y sincronización

- `GET /api/catalog-state?action=get` con Bearer devuelve el catálogo privado, cupones, configuraciones, historial de pedidos, eventos de inventario y `catalogVersion`.
- `POST /api/catalog-state?action=sync` con Bearer acepta el mismo contrato web: `{ writeProtocol: 2, baseCatalogVersion, data: { products, coupons, contactSettings, storeSettings, productTypeRecords, filterTagRecords, inventoryMovement? } }`. La app debe partir de un snapshot reciente, conservar las colecciones no editadas y enviar la versión recibida. Ante `409 CATALOG_VERSION_CONFLICT`, debe mostrar el conflicto y volver a cargar antes de reintentar; no sobrescribir automáticamente.
- `GET /api/orders?action=list` con Bearer devuelve todos los pedidos. `POST /api/orders?action=update|delete|delete-many` usa el mismo cuerpo y validaciones que el panel web. Las transiciones de estado se validan también en el servidor; no basta con ocultar botones en la app.
- `POST /api/orders?action=pos-create` con Bearer registra una venta de mostrador en **una sola transacción**. Recibe `{ productId, color, size, quantity, paymentMethod, deliveryType, customerName?, customerPhone?, deliveryAddress? }`, donde `paymentMethod` es `cash`, `transfer` o `card_link`, y `deliveryType` es `pickup` o `delivery`. El servidor obtiene precio e imagen desde su catálogo, valida existencias y confirma juntos el pedido `ADR-POS-*`, el descuento de la variante y el evento de inventario. Si cualquiera falla, no persiste ninguno.
- `GET /api/realtime-sync?action=status` con Bearer devuelve `versions` e `isAdmin: true`; usarlo para detectar cambios antes de refrescar el catálogo o los pedidos.
- `POST /api/catalog-state?action=image-upload` con Bearer genera autorización temporal de ImageKit. La imagen se sube directamente según el flujo web existente.
- Al crear un pedido web nuevo, el backend envía una notificación Expo Push a los dispositivos administradores registrados. Los reintentos idempotentes no duplican la alerta y los tokens ya no registrados se depuran.

Los movimientos manuales de inventario siguen usando el protocolo actual del catálogo con `inventoryMovement` y `baseCatalogVersion`. El `RealApiClient` es el cliente predeterminado de la app en modo Servidor real; `MockApiClient` se conserva solo para demostraciones locales.

## Errores que debe manejar el cliente

### Extensión POS de múltiples artículos

`POST /api/orders?action=pos-create` también acepta
`{ items: [{ productId, color, size, quantity }], idempotencyKey, paymentMethod,
  deliveryType, customerName?, customerPhone?, deliveryAddress? }`.
La clave es obligatoria para esta forma: 12–120 caracteres alfanuméricos,
guion o guion bajo. Se admiten 1–25 líneas y cantidades enteras 1–25;
las variantes repetidas se consolidan sin superar ese límite.

La operación valida todas las variantes antes de mutar el almacén y
calcula el total en centavos con precios del servidor. Responde 201 con
`order`, `stockEvents`, `catalogVersion` y `replayed: false`. Mantiene
`stockEvent` como primer evento para compatibilidad. Un reintento con
la misma clave y contenido responde 200, devuelve el mismo pedido y
`stockEvents: []`, `replayed: true`. Reutilizar la clave con contenido
distinto responde `409 POS_IDEMPOTENCY_CONFLICT`.

### Precio acordado por artículo

Cada línea POS admite `salePrice?: number`, precio **unitario** acordado por
un administrador. Se aceptan $0.01–$1,000,000, con máximo dos decimales;
no se admiten cadenas, importes negativos ni descuentos que dejen precio cero.
Sin este campo, el servidor usa el precio vigente del catálogo. Los campos
antiguos `price`, `unitPrice` y `total` del cliente siguen sin tener efecto.
Una misma variante no puede tener precios distintos dentro de una venta.

El catálogo no se modifica. El pedido conserva `items[].catalogPrice` como
snapshot, `items[].price` como importe unitario cobrado y `items[].salePrice`
cuando hubo precio explícito. `total` y `paymentBaseTotal` son la suma cobrada;
`discountAmount` suma solamente las rebajas frente al catálogo y `subtotal`
es `total + discountAmount`. Un precio mayor al catálogo también es válido y
no genera un descuento negativo. Todos los cálculos se hacen en centavos.

Antes de escribir un precio acordado, la app consulta la capacidad
`capabilities.posSalePrice === true` en `GET /api/realtime-sync?action=status`
autenticado. No está expuesta en `public-status` ni a clientes sin sesión
admin. Si falta, la app no envía el POST: evita que un backend antiguo ignore
silenciosamente el descuento. Publicar el backend **antes** de la OTA.

La clave idempotente incluye el precio acordado. Reintentar con otro precio
devuelve 409 sin mutar stock. Reintentar el mismo pedido sigue devolviendo el
importe original aunque luego cambie el catálogo. La app comprueba precios,
cantidades y total de la respuesta antes de borrar la recuperación local.

La app conserva petición y clave antes de enviarlas; un resultado
incierto bloquea ventas nuevas hasta reconciliarlo, incluso tras
reabrir la pantalla. La autenticación expirada no debe eliminar esta
recuperación. No mostrar éxito ante errores de red o almacenamiento.

- `401`/`403`: sesión inválida o permiso denegado. Borrar token local y pedir nuevo login si la comprobación de sesión confirma expiración.
- `409 CATALOG_VERSION_CONFLICT`: refrescar, revisar diferencias y reintentar solo tras confirmación.
- `429`: respetar `Retry-After`.
- `5xx` o red desconectada: conservar borrador local y permitir reintento; no afirmar que se sincronizó.

Los endpoints aceptan el token solo en la cabecera `Authorization`, nunca en la URL. Las comprobaciones de origen existentes permanecen activas para peticiones que envían `Origin` o `Referer`; las solicitudes nativas pueden omitir ambas cabeceras.

Las notificaciones push Android requieren configurar un proyecto EAS y credenciales FCM para esa aplicación, instalar una compilación de desarrollo/producción y habilitar el permiso del teléfono. Expo Go en Android no recibe notificaciones push remotas.

## Entrada de mercadería por lote

`POST /api/catalog-state?action=inventory-restock` usa la autenticación admin
existente (Bearer nativo o cookie con CSRF), validación JSON y límites de
peticiones. No se añade otra función de Vercel.

```json
{
  "writeProtocol": 2,
  "idempotencyKey": "restock-1790690000000-abcdef1234567890",
  "reason": "Mercadería nueva",
  "items": [
    { "productId": "prenda-a", "color": "Negro", "size": "M", "quantity": 5 },
    { "productId": "prenda-a", "color": "Negro", "size": "L", "quantity": 3 }
  ]
}
```

La clave se genera con el tiempo vigente del teléfono; el ejemplo es ilustrativo.
Se aceptan 1–100 variantes y cantidades enteras numéricas de 1–999. Duplicados
de una variante se consolidan hasta ese mismo máximo. El motivo debe tener
1–200 caracteres. Los campos adicionales no alteran precios ni stock final.

La transacción resuelve todas las variantes bajo el bloqueo del almacén y
suma al stock **actual**. No envía una copia del catálogo ni depende de una
versión anterior. Si falta una variante, la entrada completa se rechaza sin
sumar cantidades. Se reconstruye `stockBySize`, se añaden eventos y se avanza
la versión de catálogo una vez. El historial conserva su límite de 80 eventos.

Respuesta nueva `201`: `{ ok, batch, stockEvents, catalogVersion, replayed:false }`.
Reintento idéntico `200`: mismo `batch`, `stockEvents:[]`, `replayed:true`.
Cambiar cantidades/motivo con la misma clave produce `409` sin escribir.
Los recibos idempotentes viven en metadatos, no dependen del historial visible.
Solicitudes desconocidas de más de 14 días o adelantadas más de cinco minutos
se rechazan. Recibos activos se retienen 15 días como mínimo; no se expulsan
para admitir nuevos lotes. Al llegar a 1000 activos se rechazan nuevas entradas
con `503` hasta poder mantener la garantía. No se ignora un resultado incierto.

El cliente consulta `capabilities.inventoryRestock` en el estado autenticado
antes del POST. Si falta, no usa un bucle de escrituras antiguas como alternativa.
Guarda petición/clave en SecureStore antes de enviar, bloquea la edición ante
un resultado incierto y recupera la misma entrada al reabrir. Una confirmación
verificada limpia la recuperación y recarga el catálogo canónico. Un fallo de
recarga posterior no convierte una entrada ya confirmada en un nuevo guardado.

Seguridad aplicada: lista permitida de campos, autenticación/CSRF conservados,
validación numérica, límites de tamaño y atomicidad. Las referencias locales
detalladas ASVS no están disponibles; no se atribuyen requisitos concretos.
Pruebas con handler/almacén aislados: `tests/e2e/inventory-restock.test.mjs`.
Backend publicado el 29 de septiembre de 2026, despliegue
`dpl_2cCGfw8RhU7hwrfr6uTNULqmFjmD`, estado Ready y alias `.shop` activos.
Después se publicó la OTA Android `fd9f037f-2b8b-4f32-b663-d0f5623d1083`.
La entrega OTA compatible está verificada; la revisión física del teléfono y
una entrada autenticada real quedan pendientes. Las pruebas aisladas y las
consultas de producción de esta revisión no modificaron stock ni pedidos reales.

La ruta pública de notificaciones `/api/admin-push` se conserva mediante un
rewrite hacia `admin-session?action=push`; el handler interno sigue exigiendo
Bearer. Esto mantiene doce funciones desplegadas, sin excluir notificaciones.
