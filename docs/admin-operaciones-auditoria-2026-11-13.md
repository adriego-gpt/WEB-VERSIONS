# Operaciones de Adriego Admin

El backend está publicado en [adriego.shop](https://www.adriego.shop/) y [adriego.vercel.app](https://adriego.vercel.app/). Ambos dominios leen el catálogo compartido y exigen sesión de administrador para abrir el archivo. Las escrituras se verificaron con datos de prueba.

La [revisión 3](https://expo.dev/accounts/adriego-store/projects/adriego-admin/updates/f1fd08d6-0ad7-4f0d-95bb-a6e89bb27b82) está disponible en Ajustes → Actualizaciones para el APK 1.2.0. Inicio enlaza a llegadas, conteos, solicitudes y encargos. Las cantidades se agrupan en matrices por modelo y los encargos muestran el saldo antes de las prendas. El APK 1.2.1 incluye la revisión 3 desde que se instala.

| Apartado | Qué registra | Cuándo cambia el stock |
| --- | --- | --- |
| Inventario → Documentos → Conteos | Responsable, fecha y cantidades físicas en la matriz. Se puede guardar y retomar. | Al confirmar las diferencias. Si cambió una variante o hay una reserva activa, se pide revisarla. |
| Inventario → Documentos → Solicitudes | Prendas solicitadas a proveedor o taller. Se muestra lo recibido y lo pendiente. | Cada entrega confirmada suma solo las variantes recibidas. |
| Inventario → Documentos → Recepciones | Fecha real y cantidades por modelo o variante. Se puede repartir más tarde y consultar por fechas. | Al completar y confirmar el reparto entre colores y tallas. |
| Pedidos → Encargos | Clienta, prendas, total acordado, abonos, devoluciones y saldo. | La venta se registra por separado. |

Una recepción rápida conserva también un documento consultable. Los borradores pueden corregirse o cancelarse. Un documento confirmado conserva su historial. Para un ajuste posterior de stock se registra un movimiento con motivo.

La pantalla de tablet usa el ancho disponible para mostrar los datos del documento junto a las prendas. Los botones compartidos muestran foco al usar teclado y respuesta al pasar el mouse. La validación automática comprueba los umbrales de ancho y los cambios de estilo. La interacción y el aspecto en una tablet física requieren una prueba en el dispositivo.

El archivo usa el endpoint administrativo existente, con lecturas privadas y paginadas. Las escrituras incluyen un identificador de reintento y una revisión para resolver concurrencia. Los borradores, las solicitudes y los abonos no cambian la versión pública del catálogo. El límite del archivo es de 1.000 documentos o 600.000 caracteres serializados. Al llegar al límite el servidor rechaza el cambio, conservando los registros.

Las pruebas incluyen una recepción de 28 prendas por modelo, reapertura y reparto, entregas parciales, stock concurrente, abonos en centavos, pérdida de respuesta y reintentos. Se comprobó el presupuesto de funciones web sin crear un endpoint adicional.
