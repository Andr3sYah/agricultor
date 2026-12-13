# Agricultor

Aplicación web en español para conectar el campo y el mercado, construida con
Next.js App Router, TypeScript, Prisma y PostgreSQL (Neon).

## Mi negocio

Desde **Mi cuenta → Mi negocio**, el productor puede cotizar, consultar existencias bajas y descargar el QR de su perfil público. La cotización se pierde al recargar o salir. Para conservarla, usa la opción de imprimir y guarda un PDF. Cotizar no reserva productos ni registra una venta.

Para una venta externa de contado, prepara una cotización y elige **Convertir en venta**. Confirma el pago completo para descontar existencias. Los pedidos de Agricultor ya tienen su propia reserva. Evita registrarlos de nuevo. El historial permite anular una venta y devolver las cantidades al inventario. El reintegro del dinero se gestiona por separado.

Antes de desplegar ventas externas, aplica `20261213180000_external_sales` mediante el flujo de migración descrito abajo. Crea dos tablas nuevas y conserva los productos y pedidos existentes.

En **Mi negocio → Clientes y fiados**, registra un cliente privado con celular colombiano opcional. Para vender a crédito, marca **Vender fiado** al convertir una cotización, busca al cliente y confirma el pago inicial, que puede ser cero. Desde **Ver ventas y abonos** puedes registrar pagos, revisar el saldo o preparar un recordatorio en WhatsApp si hay celular. Revisa el destinatario y el saldo antes de enviarlo. Los abonos se fechan al registrarlos. Una venta con abonos queda bloqueada para anulación. Archivar un cliente conserva sus ventas y permite cobrar saldos pendientes.

Para habilitar clientes, aplica también `20261213190000_customer_credit` después de la migración de ventas. Con las variables de la base de destino configuradas y un respaldo verificado, ejecuta `npx prisma migrate deploy` y verifica con `npx prisma migrate status`. Las ventas anteriores mantienen sus datos y no se vinculan automáticamente por nombre.

**Mi negocio → Caja y reportes** requiere la migración adicional `20261213200000_cash_book`. Elige hoy, el mes en curso o hasta 31 días consecutivos. Los movimientos manuales se registran dentro del período seleccionado. La fecha propuesta es el último día del filtro. Usa la categoría y el cultivo para identificar otros ingresos y gastos. El CSV incluye el detalle del período y puede abrirse en una hoja de cálculo con separador de punto y coma.

Los pedidos aceptados suman el producto redondeado al peso y el transporte registrado. Los cobros de pedidos utilizan el comprobante confirmado. Los pagos iniciales se atribuyen a la fecha de venta y los abonos al día de registro en Colombia. Los saldos muestran lo pendiente hoy por las ventas del período. El flujo neto es el dinero recibido menos los gastos registrados. Las anulaciones excluyen el movimiento del período original y conservan el registro.

## Cosechas, rentabilidad y alertas

Aplica `20261213210000_harvest_stock` antes de desplegar esta entrega. La migración agrega dos campos opcionales a la agenda y una tabla de mínimos. El disparador de PostgreSQL actualiza el aviso dentro de la misma operación que modifica las existencias.

- En **Mi agenda**, elige Cosecha y registra la cantidad esperada y su unidad. Consulta el calendario por mes. La estimación no aumenta el inventario.
- En **Comparar rentabilidad**, calcula y fija A. Cambia el precio, la producción, el transporte o la pérdida para ver B. La unidad permanece fija y los escenarios se conservan mientras esa página esté abierta. Los precios son manuales. Al consultar SIPSA, revisa mercado, fecha y presentación antes de usar el valor.
- En **Mi negocio → Existencias bajas → Alertas por producto**, guarda el mínimo. Si ya se alcanzó, el aviso aparece al guardar. Al marcarlo leído, vuelve a aparecer únicamente después de superar el mínimo y bajar otra vez. Cambiar la unidad elimina el mínimo anterior. Consulta los avisos dentro de la aplicación.

Consulta el [plan de entregas y pruebas](docs/mi-negocio.md).

## Consumo en planes gratuitos

- Neon usa hasta tres conexiones por instancia del servidor web. El total depende de cuántas instancias abra Vercel. Usa la URL agrupada de Neon y revisa conexiones, horas de cómputo y transferencia en el panel.
- La vista de caja pide 20 movimientos y uno adicional para detectar la página siguiente. PostgreSQL resume todos los movimientos del período por día y los productos por unidad. Solo la descarga CSV solicita el detalle completo del período.
- La lista de productos y mercados de SIPSA se revalida cada hora. Las consultas de precios leen directamente las referencias disponibles. Una variedad nueva puede aparecer en la búsqueda antes que en las sugerencias.
- Los accesos principales de Mi cuenta y Mi negocio cargan sus destinos al pulsarlos. En Vercel revisa transferencia, invocaciones y transformaciones de imágenes. En Cloudinary revisa almacenamiento, transformaciones y ancho de banda.
- GitHub ejecuta CI en solicitudes de cambio y al actualizar main. Para probar una rama sin PR usa la ejecución manual de CI. Una actualización cancela la ejecución anterior del mismo PR. El importador de SIPSA sigue su horario independiente.

## Requisitos

- Node.js compatible con Next.js 16 (verificado localmente con 20.20.2).
- npm.

## Desarrollo

```bash
npm ci
npm run dev
```

La aplicación local se sirve en `http://localhost:3000`.

## Identidad y permisos

- `AUTH_SECRET`: secreto de al menos 32 caracteres usado para proteger las
  sesiones. No lo compartas ni lo guardes en el repositorio.
- `DATABASE_URL`: conexión PostgreSQL de Neon. La aplicación usa el adaptador
  serverless de Neon; configura la URL de conexión agrupada que entrega Neon.
- `API_KEY_BREVO` y `BREVO_SENDER_EMAIL`: clave y dirección remitente
  verificada en Brevo. Se usan para confirmar el correo, recuperar la
  contraseña y recibir por correo los reportes enviados desde «Reportar un
  problema», avisar al productor de una solicitud nueva y al comprador de su
  respuesta. Los reportes llegan a `andresdario.2001@gmail.com`. El build puede
  ejecutarse sin estas credenciales; para enviar correos, configura estas dos
  variables y usa una dirección remitente verificada en Brevo.
- `CRON_SECRET`: secreto aleatorio requerido para que el cron de Vercel procese
  el outbox de notificaciones una vez al día. La app intenta enviar al guardar
  el pedido; los errores recuperables se reintentan en el siguiente cron y los
  resultados ambiguos quedan registrados sin reenvío automático para evitar
  duplicados. En Vercel Hobby la hora puede variar hasta 59 minutos y un
  reintento puede tardar casi un día; el estado se muestra en el seguimiento
  del pedido. Nunca registres la clave ni direcciones de correo en logs.
- El registro manual requiere confirmar el correo. Al abrir el enlace,
  Better Auth inicia la sesión automáticamente.
- En Vercel, Better Auth usa los dominios de implementación que entrega el
  sistema (`VERCEL_URL`, `VERCEL_BRANCH_URL` y
  `VERCEL_PROJECT_PRODUCTION_URL`) para limitar los hosts permitidos.

La creación de cuenta ofrece correo y contraseña o Google. Después de confirmar
el correo del registro manual, la persona inicia sesión automáticamente y puede
comprar y consultar sus pedidos. Para Google OAuth, registra estas URI de
redirección autorizadas en las credenciales de Google:

- Desarrollo local: `http://localhost:3000/api/auth/callback/google`
- Producción de Vercel: `https://agricultor-blond.vercel.app/api/auth/callback/google`

Google bloquea el inicio de sesión desde algunos navegadores integrados en
aplicaciones. Si aparece el aviso de compatibilidad, abre el sitio directamente
en Safari o Chrome y vuelve a intentarlo. El callback conserva el dominio
original, por lo que la URI autorizada debe coincidir con el dominio desde el
que se inicia el acceso.

La URI de producción corresponde al endpoint de callback predeterminado de
Better Auth (`/api/auth/callback/google`). Si el dominio de producción de
Vercel cambia, actualiza esta URI con el nuevo dominio. Si habilitas Google en
un dominio de preview, registra también la URI exacta de ese dominio.

La opción
**Vender productos** abre el inventario de esa misma cuenta. Quienes tengan el
correo pendiente pueden solicitar el enlace desde el inicio de sesión.
La recuperación de contraseña
envía un enlace de un solo uso, válido por una hora, mediante Brevo; la pantalla
de solicitud no revela si el correo tiene una cuenta.

`META_WEBHOOK_VERIFY_TOKEN` se usa para la verificación inicial del webhook de
Meta. `META_APP_ID`, `META_APP_SECRET` y `META_GRAPH_API_VERSION` todavía no
son consumidas por el código. Antes de desplegar esta versión, aplica
`npx prisma migrate deploy` para incorporar los campos de galería y perfil.

Define `APP_URL` con el origen público completo, incluido https, para incluir
el enlace del producto en WhatsApp. En Vercel se usa el dominio del proyecto
si no se define. El comprador revisa y envía el mensaje.

Después de publicar, el vendedor puede subir una portada y dos fotos adicionales
por oferta y una foto para su perfil público. Se acepta JPG, PNG o WebP de hasta
5 MB por archivo. El navegador intenta reducir cada imagen antes de enviarla.
Cloudinary reemplaza el archivo del mismo espacio y el catálogo solo pide
la portada. La carga se firma en el servidor. Para
habilitarla, configura `CLOUDINARY_URL` o las tres variables servidoras
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`.
También se admite `COUDINARY_API_KEY` si falta `CLOUDINARY_API_KEY`. La variable
`CLOUDINARY_URL` tiene prioridad sobre las claves separadas.
Nunca uses prefijos `NEXT_PUBLIC_` para estas credenciales. Si faltan, se
informan los nombres necesarios y se puede seguir publicando sin foto.
`.env.example` enumera las variables sin valores; no revela qué variables están
guardadas en Vercel.

El formulario público de reportes aplica una trampa honeypot, valida el origen y
el tamaño del mensaje, y limita cada dirección IP a tres envíos cada diez
minutos por instancia de servidor.

El esquema y sus migraciones están versionados, pero Vercel no las aplica
automáticamente: el build solo genera Prisma y compila Next.js. En el flujo de
release, antes de desplegar código que dependa de una migración, ejecuta
`npx prisma migrate deploy` desde un job de migración aprobado, con
`DATABASE_URL` proporcionada por el entorno seguro de ese release. No agregues
la migración al build de Vercel: también se ejecuta en previews y podría apuntar
a una base compartida. Verifica el entorno objetivo y un respaldo antes de
ejecutar; nunca uses la URL de producción para desarrollo o pruebas. CI aplica
las migraciones únicamente a su PostgreSQL local desechable.

El error Prisma `P2021` con `public.OrderNotification` faltante puede indicar
que no se aplicó `20261124010000_order_notifications_and_price_reference`, que
crea la tabla del historial de avisos. Revisa el ledger de Prisma y confirma
que la URL, base y esquema sean los mismos que usa el despliegue. Si la
migración figura aplicada pero la tabla no existe, hay drift de esquema:
`prisma migrate deploy` omitirá esa migración. No edites el ledger ni ejecutes
SQL manual para recrearla; detén el release y prepara una reparación revisada
o una restauración con respaldo verificado. Solo si la migración está pendiente
en la base correcta, aplícala mediante el flujo de release aprobado y después
despliega el código.

El catálogo y la ficha muestran la fecha del precio en hora de Colombia
cuando la base tiene aplicada la migración
`20261119000000_product_price_updated_at` y existe una fecha registrada.
Mientras falte la migración o para precios antiguos sin fecha, se muestra
«Fecha del precio no disponible». Actualiza las bases con las migraciones
versionadas, que instalan también el registro automático de esta fecha.

El formulario de producto enlaza a **Consultar precio de referencia** junto al
precio propio, sin casillas ni cambios automáticos. La página pública
[/referencias-precios](/referencias-precios) conserva producto, mercado, fecha,
fuente y unidad; no convierte unidades ni sustituye el valor que escribe el
productor. Las observaciones de más de 48 horas se identifican como antiguas.
Los campos de preferencia antiguos permanecen en la base por compatibilidad,
pero ya no se usan en la interfaz.

La fuente consultada es el [componente de precios mayoristas SIPSA del DANE](https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas).
Un workflow de GitHub Actions revisa la página de lunes a viernes y solo
descarga/importa el anexo diario oficial más reciente si aún no está registrado.
No utiliza Vercel Cron ni consulta DANE en cada visita; los precios conservan
fecha de observación y se marcan antiguos después de 48 horas. El workflow
requiere el secret `SIPSA_DATABASE_URL` con permisos limitados a la tabla SIPSA;
la simulación manual no escribe en la base. El procedimiento, frecuencia,
límites de costo y configuración están en
[`docs/precios-referencia.md`](docs/precios-referencia.md).
El anexo diario comprobado publica cotizaciones en COP/kg para 16 mercados,
con nombres de producto que conservan las variedades/presentaciones y marca
`n.d.` cuando no hay observación. No publica rangos mínimos y máximos. No se
encontró una licencia explícita de reutilización del archivo; las pruebas usan
fixtures sintéticos. El anexo se conserva con atribución y procedencia como la
fuente SIPSA adoptada por decisión operativa del proyecto. La
importación manual de archivo sigue disponible; el workflow no aplica
migraciones y requiere que exista previamente la tabla SIPSA.

Las reservas crean el evento de correo en la misma transacción y prueban su
despacho por Brevo inmediatamente después del commit, con un límite de cinco
segundos. El pedido permanece registrado aunque el correo falle o expire: el
estado de entrega queda en el outbox y el cron diario vuelve a intentar los
eventos pendientes. La interfaz informa por separado el estado del pedido y el
del correo; solo marca el correo como enviado tras una respuesta exitosa del
proveedor.

Los cambios manuales de precio guardan un historial transaccional con valor
anterior y nuevo, actor productor, observación y aplicación. Requieren la
migración `20261124120000_product_price_audit_and_reference_consent`.

## Catálogo, pedidos e inventario

El perfil comercial público requiere la migración
`20261120030000_seller_profile`. Cada vendedor decide si lo publica. Los
campos de contacto y sus permisos de visibilidad requieren la
migración `20261125193000_seller_profile_contact_opt_in`; son privados por
defecto. La migración `20261127100000_public_seller_contacts` agrega el barrio
aproximado y el registro de aceptación explícita para publicar teléfono y correo.
La migración `20261127150000_seller_profile_department` agrega el departamento
sin sobrescribir los municipios existentes. La ubicación se elige de un catálogo
local de departamentos y municipios; los municipios heredados se conservan y se
precargan cuando se pueden asociar sin ambigüedad. La venta pide completar
ubicación y contacto antes de mostrar el formulario de oferta. El borrador del
producto se conserva en la sesión al volver de la configuración. El titular puede editar los datos guardados desde
**Mi cuenta → Editar mis datos** o desde su perfil
público. La ficha muestra siempre municipio y departamento. El nombre
comercial, el título y la descripción se pueden dejar vacíos. El nombre de
cuenta no se copia al nombre público. La ubicación exacta requiere permiso
explícito. Al retirar la foto se desvincula del perfil, sin borrar el recurso
de Cloudinary.

El perfil se puede publicar sin contactos. El teléfono y correo guardados
se muestran en el editor del titular y solo se publican con consentimiento.
Retirar ese permiso oculta las ofertas. Volver a darlo no las republica.

La opción de compartir el teléfono de contacto con el comprador de un pedido
aceptado requiere aplicar en Neon la migración
`20261120000000_order_seller_contact`. Hasta entonces, sigue
disponible el resumen para copiar y coordinar la entrega. Se reutiliza el número
guardado en el perfil; los campos antiguos de WhatsApp se conservan para leer
perfiles existentes, pero ya no se editan por separado.
Los datos acordados de entrega requieren la migración
`20261120010000_order_delivery_details`.
La confirmación del comprador requiere
`20261120020000_order_delivery_confirmation`. Cualquier cambio en el envío o la
recogida vuelve a dejar esos datos pendientes de confirmación.
Confirmar la recepción y calificar al vendedor requiere la migración
`20261120040000_order_receipt_rating`.
Las instrucciones de pago externo requieren la migración
`20261120050000_order_external_payment`. Si cambia el acuerdo de entrega,
el vendedor debe volver a configurar el pago después de la nueva confirmación.
Registrar que el vendedor recibió el pago requiere las migraciones
`20261120060000_order_payment_receipt` y
`20261123000000_order_payment_events`. La migración
`20261128120000_seller_external_payment_links` agrega enlaces externos de
Mercado Pago y otros destinos HTTPS sin retirar la columna anterior de Wompi;
conserva los enlaces Wompi existentes. En cada pedido aceptado, el vendedor
puede elegir transferencia, contra entrega o un enlace de su comercio en Wompi,
Mercado Pago u otro host HTTPS. Esta configuración es por pedido, no por perfil,
y no guarda credenciales de pasarelas. Los enlaces se limitan al pedido y se
muestran a las partes autorizadas; el comprador ve el total registrado y el host
antes de abrir el destino. El pago ocurre fuera de Agricultor, directamente al
vendedor. No se procesan cobros ni se confirma un pago por visitar el enlace:
el vendedor verifica manualmente el abono y registra la confirmación. Al
confirmar, puede guardar una referencia externa opcional; comprador y vendedor
ven el estado, el importe y la fecha en el historial. No se almacenan datos de
tarjeta, credenciales ni se usan webhooks. Wompi sigue limitado a ofertas con
precio fijo; cualquier enlace requiere un total acordado y válido. Los enlaces
genéricos aceptan solo HTTPS y muestran el host de destino. No se requieren
variables de entorno nuevas.

Los productores administran sus productos y pueden publicarlos explícitamente.
En «Mis productos», pueden marcar una oferta como agotada con una acción rápida:
se detienen los pedidos nuevos y se conservan las reservas existentes.
El catálogo público conserva visibles las ofertas publicadas con inventario
disponible o reservado que tengan contacto aceptado y departamento y municipio
válidos;
si todo está reservado, no se aceptan nuevas solicitudes. En cada oferta se
muestran teléfono, correo, municipio y departamento después de la aceptación
explícita del productor; barrio/vereda es opcional. El teléfono se usa para
llamadas y WhatsApp. Una ubicación exacta es opcional, queda privada por defecto
y solo se publica con una aceptación independiente e informada; requiere la
migración `20261127113000_seller_exact_location_opt_in`. La ubicación de entrega
de cada pedido es independiente y permanece privada para comprador y vendedor
autorizados.
Categorías, unidades y precio por unidad en pesos enteros COP siguen siendo
hipótesis provisionales descritas en `PLAN.md`.

La solicitud requiere una cuenta de comprador; el flujo de pedido como invitado
sigue pendiente de acuerdo con `PLAN.md`. Cada solicitud reserva inventario en
una actualización condicional atómica; el productor propietario puede aceptarla
o rechazarla. Aceptar consume la reserva y rechazar la devuelve a la
disponibilidad. El pedido conserva una instantánea del producto, unidad y
precio, además del historial de estados. Las notificaciones se registran en un
outbox transaccional y el correo se reintenta después del commit. La entrega y
el pago se coordinan entre las partes: Agricultor puede guardar instrucciones y
confirmaciones externas, pero no procesa ni custodia pagos, no factura ni
organiza transporte.

## Uso sin conexión (primer corte)

La aplicación registra un service worker propio, sin plugin adicional, y ofrece
una pantalla estática mínima cuando se intenta abrir `/` o `/catalogo` sin red.
Solo esa pantalla genérica se guarda en Cache Storage como respuesta creada por
el propio service worker; no contiene productos, cantidades ni datos de sesión.
La navegación pública siempre intenta consultar al servidor primero.

No se guardan páginas ni respuestas del catálogo, archivos de autenticación,
`/mi-cuenta`, pedidos, APIs ni mutaciones. El indicador sin conexión advierte
que el catálogo/las cantidades pueden no estar actualizados. Se requiere
conexión para solicitar: no se crean borradores, no se envían solicitudes y no
se confirma ninguna operación offline. El primer registro del service worker
requiere conexión; la pantalla mínima queda disponible después de que termine
su instalación. No se implementan sincronización ni resolución de conflictos.

## Comprobaciones

```bash
npm run db:generate
npm run db:validate
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
npm test
```

`npm run db:generate` genera el cliente Prisma y `npm run db:validate` valida el
esquema sin conectarse a la base. Las pruebas unitarias no requieren
credenciales. La prueba de integración solo se ejecuta con
`TEST_DATABASE_URL` apuntando a una base PostgreSQL local y desechable cuyo nombre
empiece por `agricultor_test` y con el esquema de migraciones ya aplicado; nunca
usa `DATABASE_URL` ni ejecuta migraciones. No apuntes `TEST_DATABASE_URL` a una
base de producción. `npm run test:e2e` prueba registro, inicio de sesión,
recuperación y el flujo de pedidos contra el servidor de producción construido;
también requiere esa base local desechable y el esquema aplicado. La recuperación
usa un stub HTTP local de Brevo y no envía correos reales. `npm test` ejecuta
pruebas HTTP de producción y necesita que se corra `npm run build` antes. El
build requiere `AUTH_SECRET` y `DATABASE_URL`, pero no ejecuta consultas ni
migraciones.

En CI, el workflow crea un servicio PostgreSQL 16 desechable por ejecución,
aplica allí las migraciones y pasa su URL de prueba explícitamente a integración
y E2E; no depende de un `TEST_DATABASE_URL` local, `.env` ni secretos de
producción. El build recibe una URL de marcador y un secreto temporal generado
para CI, y no conecta con la base.

Para poblar manualmente esa misma base local con productos visibles en el
catálogo, ejecuta `npm run db:seed:demo` con `TEST_DATABASE_URL` configurada
para una PostgreSQL en `localhost`, `127.0.0.1` o `::1` cuyo nombre empiece por
`agricultor_test`. El comando no carga `.env`, no usa `DATABASE_URL` y rechaza
conexiones remotas o bases con otro nombre. Es idempotente y solo inserta o
actualiza sus identificadores reservados `demo-*`; no borra filas. Crea un
productor ficticio sin credenciales y productos publicados marcados `DEMO`.
Registra manualmente tu propia cuenta para probar como comprador; el productor
de demostración no puede iniciar sesión ni responder pedidos. Para probar
respuestas, registra tu propia cuenta productora y publica un producto. Este
comando no siembra ni modifica la base del sitio desplegado; prepara únicamente
un entorno local descartable.
