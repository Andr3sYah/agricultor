# Agricultor | Plan de ventas por volumen

Ver el [plan por etapas de Mi negocio](docs/mi-negocio.md) para cotizaciones, ventas externas, cartera y planificación agrícola.

## Enfoque

Ayudar a productores a publicar lo que tienen disponible y vender por volumen a quienes compran para revender, abastecer o distribuir. En el catálogo, esos compradores deben poder decidir rápido si una oferta les sirve por cantidad, unidad, ubicación, precio y fecha. El productor debe obtener valor incluso antes de cerrar su primera venta con el conversor, la calculadora de costos y su inventario.

El primer piloto se propone en una zona y con uno o dos productos que los participantes ya comercialicen. Se usará el acceso comprador existente para probar con distribuidores y comercios. La identidad comercial, sus requisitos y quién puede comprar o vender por volumen se definirán según el piloto.

La cuenta de comprador seguirá disponible y se recomendará para ver respuestas y conservar el historial. La solicitud como invitado es un flujo pendiente y se añadirá como alternativa, con datos mínimos de contacto y entrega.

## Punto de partida

La aplicación ya tiene cuentas y recuperación por Brevo, catálogo público, inventario, reservas, solicitudes con aceptación o rechazo, seguimiento, favoritos, agenda, conversor y calculadora. Los pedidos guardan el precio y la unidad de la solicitud y el flujo actual pide revisar la oferta si cambia antes de reservar. El historial de este archivo conserva las propuestas anteriores. Las prioridades de esta versión guían el trabajo nuevo.

## 1. Ofertas por volumen y precios del día

**Razón para volver.** El productor puede actualizar lo que vende desde el celular. El comprador puede consultar una oferta útil antes de llamar o hacer un viaje.

- En «Mis productos» el productor puede cambiar por separado el precio y la cantidad disponible desde cada tarjeta, o marcar como agotada una oferta para detener pedidos nuevos con una acción. Las reservas existentes se conservan. El piloto debe validar estas acciones. Un cambio de cantidad conserva las reservas y la fecha del precio. Para ofertas antiguas sin historial de precio, el catálogo indica que la fecha no está disponible.
- Mostrar también la fecha del precio en la tarjeta privada de «Mis productos», para que el productor identifique cuándo confirmó el dato antes de actualizar la oferta. Si es un registro antiguo sin fecha conocida, indicarlo explícitamente.
- Validar pedido mínimo, unidad y presentación comercial con operaciones reales. Para un bulto de peso variable, indicar su peso acordado o cotizar en kilos. Confirmar con compradores qué datos necesitan sobre calidad y fecha disponible antes de convertirlos en campos obligatorios.
- Explorar vigencia elegida por el productor y la opción «Consultar precio» si acuerdan el valor por llamada o mensaje. Definir con el piloto qué ocurre al vencer una oferta, cómo se confirma una cotización y cuándo se libera inventario antes de implementar esos flujos.
- Mantener el precio manual bajo control del productor. Al confirmar un pedido, ambas partes deben ver la cantidad, unidad, precio acordado y total. Una edición posterior de la oferta solo aplica a nuevas operaciones. Si cambia antes de solicitar, el comprador revisa el nuevo dato.
- Primera versión SIPSA implementada: página de referencias filtrable y paginada, enlace de consulta de solo lectura junto al precio, tabla de observaciones por combinación exacta y un importador local idempotente. El anexo diario comprobado del 27 de noviembre de 2026 contiene un valor en COP/kg por producto y mercado, 16 mercados, etiquetas de variedad/presentación y `n.d.` para ausencias; no publica rangos mínimos y máximos. No se convierte la unidad ni se infieren equivalencias. La página identifica datos de más de 48 horas como antiguos y mantiene el precio del productor bajo su control. El proyecto decidió proceder con los anexos públicos oficiales sin requerir autorización individual adicional. La búsqueda de catálogo encontró conjuntos SIPSA geográficos de 2013, no el anexo diario de precios. Detalle, URLs y evidencia en [`docs/precios-referencia.md`](docs/precios-referencia.md).

## 2. Pedido y entrega coordinados por el negocio

**Razón para volver.** Comprador y productor ven qué se acordó y cuál es el siguiente paso, aunque coordinen por fuera de la aplicación.

- Conservar el seguimiento actual y validar una secuencia corta de entrega. Propuesta para probar con ambos roles: pedido aceptado, listo para recoger o despachado y recepción confirmada. Guardar actor y hora de cada cambio. Definir quién cambia cada estado y cómo se reporta una entrega parcial, dañada o que no llegó.
- Acordar recogida o envío, responsable, fecha o franja y costo si corresponde. Cada negocio organiza el transporte. Compartir direcciones exactas y datos de contacto solo entre las partes autorizadas.
- En pedidos aceptados, ambas partes pueden copiar el resumen para coordinar por WhatsApp o el canal que ya usen. El resumen contiene el producto, la cantidad y el importe registrado. Validar con el piloto si hace falta compartir enlaces de contacto con autorización.
- Probar que cualquier actualización repetida conserva un solo evento, que el pedido queda registrado si falla una notificación y que una persona ajena al pedido no puede verlo ni modificarlo.

## 3. Notificaciones y calificaciones

- «Avisos de pedidos» muestra al vendedor las solicitudes por responder y al comprador las respuestas recientes. Cada aviso abre el pedido correspondiente.

- El distribuidor puede publicar su perfil comercial con descripción, municipio y ofertas disponibles. El contacto de coordinación permanece en el pedido.

**Razón para volver.** El productor se entera a tiempo de una solicitud y quien compra puede evaluar negocios que sí completan entregas.

- Empezar con correo para el productor cuando recibe una solicitud y para el comprador cuando hay una respuesta. Considerar despacho o cambios de entrega solo si los participantes los necesitan. El correo debe llevar al pedido y omitir dirección, datos bancarios y detalles sensibles.
- Reutilizar Brevo cuando se autoricen el remitente y el entorno de prueba. Persistir cada evento en la transacción del pedido y probar el despacho inmediatamente después del commit con tiempo límite; el cron diario reintenta fallos. El outbox usa claim atómico y token de fencing para deduplicar workers concurrentes. El fallo del correo no revierte la reserva, y la interfaz no declara enviado el correo hasta confirmarlo. Probar con un sustituto local antes de cualquier piloto con destinatarios reales.
- El comprador puede confirmar la recepción completa y dejar una calificación de 1 a 5 por pedido. El perfil público muestra el promedio y el número de calificaciones. Para añadir reseñas escritas, definir reporte, moderación y correcciones. Validar si también hace falta calificar compradores.

## 4. Formas de pago

En pedidos aceptados con entrega confirmada y teléfono compartido por el vendedor, se pueden registrar instrucciones de transferencia, contra entrega o un enlace externo de Wompi, Mercado Pago u otro destino HTTPS. El enlace se guarda por pedido, no en el perfil: así el vendedor lo asocia al total confirmado de esa operación y evita reutilizar por defecto un enlace con otro importe. El comprador ve el importe y el host de destino antes de salir de Agricultor. El pago va directamente al vendedor y se hace fuera de la app; el vendedor registra manualmente el abono después de verificarlo. No hay procesamiento, custodia, webhook ni confirmación automática. Quedan pendientes ajustes, pagos parciales y automatización. Un cambio en la entrega retira las instrucciones anteriores.

**Razón para volver.** Las partes conservan un resumen de cuánto se debe, a quién y en qué momento se acordó pagar.

| Opción | Alcance propuesto | Qué validar |
| --- | --- | --- |
| Transferencia directa | El comprador transfiere al vendedor por fuera de Agricultor. El vendedor puede registrar que recibió el pago. | Quién verifica en su banco, qué hacer con pagos parciales y cómo resolver desacuerdos. Un comprobante del comprador equivale a un reporte, y la confirmación de recepción corresponde al vendedor. |
| Pago contra entrega | Comprador y vendedor acuerdan pagar al recibir. El vendedor registra lo recibido cuando lo verifica. | Quién cobra, medios aceptados, costos de transporte y procedimiento si la entrega o el cobro falla. |
| Enlace externo Wompi | El vendedor pega el enlace de su comercio en el pedido aceptado y confirma que coincide con el total. Solo se habilita con oferta de precio fijo. | Alta del comercio, comisiones, conciliación, titularidad, reversos y soporte. [Wompi, enlaces de pago](https://docs.wompi.co/docs/colombia/links-de-pago/) |
| Enlace externo Mercado Pago | El vendedor pega un enlace de pago generado en Mercado Pago y lo asocia al total de ese pedido. Se acepta el dominio colombiano de enlaces o su dominio corto oficial. | Alta del comercio, comisiones, conciliación, titularidad, reversos y soporte. La app no consulta ni confirma la transacción. |
| Otro enlace externo | Solo HTTPS; Agricultor muestra al comprador el host y abre el enlace en otra pestaña. | El vendedor confirma el destino y el importe. Agricultor no verifica el proveedor ni el enlace. |

Propuesta para el piloto: transferencia directa o contra entrega, según lo que las partes acepten. Guardar el método acordado y la confirmación del vendedor si hace falta. Mantener el estado de pago separado del de entrega. Dejar la custodia, el reparto de fondos y la integración de múltiples comercios para una decisión posterior con requisitos, revisión legal y un entorno de pruebas. El plan no requiere claves nuevas. Si luego se aprueba una integración, primero se definen la cuenta responsable, las credenciales de prueba y su configuración por un canal seguro.

## 5. Herramientas para gestionar el negocio

### Herramientas existentes comprobadas

- **Productor:** inventario privado y ofertas publicadas, edición rápida de precio y disponibilidad, pedidos recibidos, resumen de cuenta, agenda de labores, conversor agrícola, calculadora de costos y margen, historial manual de cambios de precio y referencias SIPSA filtrables.
- **Comprador:** catálogo, ficha y solicitud de pedido, seguimiento de pedidos, favoritos y avisos en su cuenta.
- **Límites actuales relevantes:** la analítica es un historial manual (no pronósticos); SIPSA es una referencia de solo lectura y no cambia el precio de la oferta. La calculadora no guarda datos. Los pedidos aceptados ya se pueden descargar en CSV.

### Mejoras a herramientas existentes (priorizadas)

| Prioridad / herramienta | Mejora y cómo comprobarla | Valor con poca actividad | Esfuerzo / riesgo | Móvil y escritorio | Costo operativo |
| --- | --- | --- | --- | --- | --- |
| **P0 — Calculadora (implementada en este cambio)** | Descontar una merma configurable del rendimiento; sumar empaque y poscosecha como costo separado; mostrar cantidad vendible, costo unitario, precio de equilibrio, ingreso y ganancia/pérdida. Verificar con casos matemáticos, validación de 0–100 % y prueba de campos y rejilla adaptable. | Un productor puede saber si una cosecha cubre sus costos sin esperar pedidos del marketplace. | Bajo; riesgo bajo porque es una estimación transparente y sin impuestos supuestos. | Campos apilados en móvil y en dos columnas en pantallas amplias; resultados legibles en ambos tamaños. | Ninguno adicional: cálculo en navegador, sin guardar ni enviar datos. |
| **P1 — Inventario y conversor** | En el piloto, medir el tiempo para cambiar existencias/precio desde el teléfono y comprobar las unidades usadas. Añadir filtros o ayudas solo si productores con varios productos los necesitan; no duplicar los controles rápidos que ya existen. | Facilita el trabajo de una persona que publica pocas ofertas y puede actualizar desde el campo. | Bajo/medio; validar términos, tamaños táctiles y riesgo de confundir reservado con disponible. | Probar ancho móvil estrecho, teclado y escritorio; conservar formularios de una columna en móvil y rejillas amplias donde quepan. | Ninguno previsto; mantener las operaciones actuales y evitar consultas repetidas. |
| **P2 — Analítica manual y SIPSA** | Aclarar fecha, unidad, mercado y contexto al comparar registros. Probar que una observación antigua se identifica como tal y nunca sustituye el precio propio. | Da contexto para decidir incluso antes de concretar una venta, sin prometer una predicción. | Bajo; el riesgo principal es interpretar una referencia como cotización. | Mantener filtros y tablas utilizables sin desplazamiento horizontal innecesario en teléfono; validar tabla amplia en escritorio. | Mantener la importación SIPSA manual e idempotente; no añadir scraping, sincronización programada ni llamadas pagadas. |

### Herramientas nuevas propuestas (no implementadas)

| Prioridad / herramienta | Alcance y criterio para decidir | Valor con poca actividad | Esfuerzo / riesgo | Móvil y escritorio | Costo operativo |
| --- | --- | --- | --- | --- | --- |
| **P3 — Presupuesto de compra multi-producto (condicionado al piloto)** | Prototipo client-side para anotar producto, cantidad, unidad y precio y ver el total estimado; no reserva existencias ni confirma precios. Construir solo si compradores reportan que hoy consolidan varias ofertas manualmente. Criterio: un comprador puede revisar y corregir el total antes de enviar solicitudes separadas, sin crear pedidos implícitos. | Útil para una tienda o distribuidor que compra a varios productores, aunque el marketplace aún tenga pocas ofertas. | Medio; riesgo de aparentar una cotización o reserva confirmada. | Filas editables apiladas en móvil; tabla o filas compactas en escritorio; total siempre visible y accesible. | Ninguno si permanece en el cliente y no conserva datos ni incorpora servicios externos. |
| **P4 — Bitácora guardada de costos por cosecha (pospuesta)** | Evaluar solo si productores solicitan comparar temporadas; definir antes privacidad, respaldo y eliminación de datos. No convertir la calculadora actual en un servicio de registro sin esa validación. | Aporta valor entre ventas, pero solo si se usa en varias cosechas. | Medio/alto por persistencia y sensibilidad de datos. | Requeriría validar entrada rápida en campo y lectura/comparación en escritorio. | Evitar una base de datos, tareas programadas o infraestructura nueva hasta demostrar demanda y presupuesto. |

**Regla de implementación:** priorizar tareas que den valor al negocio de una sola persona; usar pruebas reproducibles, componentes existentes y cálculo local. No agregar APIs, proveedores pagos, tablas, cron, sincronización automática ni workflows/Actions por defecto. No aplicar impuestos o tarifas universales: cualquier cálculo fiscal queda fuera hasta contar con fuente vigente y reglas según el caso.

## Orden de trabajo y criterio para avanzar

1. **Validar operaciones reales.** Pedir a productores y compradores que reconstruyan una venta reciente, desde cuánto pudieron ofrecer hasta cómo confirmaron recepción y pago. Registrar palabras usadas, unidades, mínimos, cambios del precio durante el día, responsables, acuerdos y excepciones. Evitar recoger contactos privados o datos bancarios reales para la prueba.
2. **Validar el cambio de precio.** Probar en móvil la actualización rápida, la revisión del comprador y la conservación del precio acordado en un pedido previo. El catálogo y la ficha muestran la fecha cuando está registrada. Verificar la migración en producción para habilitar el registro allí. Acordar con el piloto las reglas de vigencia antes de introducir vencimientos.
3. **Completar una entrega.** Probar con pedido simulado y coordinación externa. Avanzar cuando comprador y productor puedan identificar quién actúa a continuación y qué hacer si no hay recepción conforme.
4. **Avisar y generar confianza.** Agregar correos de los eventos acordados y luego calificaciones verificadas. Evaluar pagos integrados solo si el piloto muestra que el acuerdo y la confirmación externa generan trabajo o errores frecuentes.

Medir en el piloto cuánto tarda publicar o actualizar una oferta desde el celular, cuántas solicitudes llegan con cantidad y precio entendidos, cuántas llegan a recepción confirmada y por qué se cae cada operación. Revisar también si los participantes vuelven al inventario o a las herramientas sin que alguien les recuerde. Acordar metas después de observar una primera ronda.

Mantener pruebas de permisos, integridad de reservas, concurrencia y recorridos móviles. Cada cambio de código debe pasar lint, typecheck, unitarias, smoke y build de producción. Ejecutar integración y E2E solo con PostgreSQL local desechable. Posponer pagos integrados, nuevos roles, integraciones sociales, sincronización sin conexión y automatización de precios hasta acordar su alcance y validación.

## Continuidad — Referencias SIPSA (28 de noviembre de 2026)

### Hecho y verificado

- Implementados importador manual idempotente, consulta paginada en PostgreSQL,
  tabla pública de referencias y enlace de solo lectura junto al precio propio.
  Archivos principales: `src/features/sipsa/`, `scripts/import-sipsa-prices.ts`,
  `src/app/referencias-precios/page.tsx`, `src/features/products/product-form.tsx`,
  `prisma/schema.prisma` y
  `prisma/migrations/20261128000000_sipsa_price_references/migration.sql`.
- Documentación de fuente, formato y reutilización: `docs/precios-referencia.md`;
  guía de importación en `README.md`. La política se revisó en las páginas
  oficiales del componente SIPSA, Transparencia, costos de reproducción e
  instrumentos de gestión del DANE, y en los metadatos de búsqueda de Datos
  Abiertos Colombia. No se encontró una licencia o permiso explícito aplicable
  al anexo diario; la evidencia y las URLs están registradas en la ficha. No se
  importó ni publicó ninguna cotización real. Los fixtures son sintéticos.
- Trazabilidad: una sola consulta a [PDF oficial del 27 de noviembre](https://www.dane.gov.co/files/operaciones/SIPSA/bol-SIPSADiario-27nov2026.pdf)
  devolvió contenido crudo. No se guardó un archivo en el repo ni se
  extrajeron/importaron/publicaron cotizaciones; solo quedó la salida temporal
  de la herramienta. No se volverán a solicitar archivos con precios hasta
  aclarar derechos; la investigación posterior usa solo política oficial y
  metadatos.
- Mejora independiente sin datos reales: el texto combinado «Producto,
  variedad o presentación» busca ahora en los tres campos, incluyendo archivos
  compatibles que separan variedad/presentación. Se preserva el filtro
  específico de variedad y presentación. Pruebas focalizadas cubren esa
  búsqueda y el escape de comodines SQL.
- Verificado en esta continuación: 153 pruebas unitarias, 26 pruebas
  smoke/política, ESLint,
  TypeScript, validación Prisma y build de producción.
- Integración/E2E con PostgreSQL no ejecutada: `TEST_DATABASE_URL` no está
  configurada; no se usó `DATABASE_URL` ni una base compartida. El build usó
  únicamente valores locales de marcador.

### En curso, bloqueos y decisiones

- El proyecto decidió continuar con los anexos públicos SIPSA sin exigir
  autorización individual adicional. No se requiere API key ni solicitud
  separada al DANE.
- El anexo oficial del 27 de noviembre de 2026 se descargó y validó el 28 de
  noviembre: el parser aceptó 426 observaciones reales y rechazó 16 filas por
  precio inválido en el formato publicado. No se importó ni publicó dato real
  a una base compartida.
- El único bloqueo concreto observado es de acceso a base de datos: no hay
  `DATABASE_URL` ni `TEST_DATABASE_URL` en esta sesión y Docker Desktop no está
  disponible. No se usó una base remota ni se revelaron credenciales.
- La migración está versionada, pero no aplicada. No se realizó despliegue.
- [PR #102](https://github.com/Andr3sYah/agricultor/pull/102) se integró el
  28-11-2026 a las 15:46 UTC mediante `844f885`. GitHub registra como actor de
  merge a `Andr3sPA`; esta sesión no ejecutó la integración.
- Los commits de continuidad `68835e0` y `2c73463` no quedaron dentro de #102.
  Se preservan en la rama de trabajo y se deben llevar a main junto con la
  siguiente revisión, no descartarlos ni reescribirlos.
- La mejora independiente de búsqueda y la documentación de la decisión están
  en `38518ca`. No se creó otro PR ni se hizo merge/deploy en esta continuación.

### Siguiente acción concreta

1. Proporcionar a la sesión una `TEST_DATABASE_URL` local desechable o abrir
   Docker Desktop en este equipo para validar las 426 observaciones oficiales
   contra PostgreSQL sin tocar Neon ni producción.
2. Una vez validado, usar una `DATABASE_URL` segura del release aprobado para
   aplicar la migración ya versionada y ejecutar el importador idempotente con
   el anexo oficial 27 de noviembre de 2026.
3. No imprimir ni compartir credenciales; el único paso concreto que falta para
   cargar la instancia desplegada es acceso confirmado a su base o migración
   ejecutada por el flujo de release aprobado.

## Continuidad — carga pública SIPSA real (28 de noviembre de 2026)

### Hecho y verificado

- El anexo oficial SIPSA del 27 de noviembre de 2026 fue descargado mediante
  HTTPS desde `dane.gov.co` y parseado con el importador existente. Se aceptaron
  426 observaciones reales y se rechazaron 16 filas por precio inválido.
- Las observaciones conservan producto, mercado, unidad `kg`, fecha
  `2026-11-27`, fuente `DANE - SIPSA` y URL exacta. No se descargó ni publicó
  un archivo en el repositorio final; no se fabricaron datos.
- No hay `DATABASE_URL`, `TEST_DATABASE_URL` ni Docker local disponible. Por
  tanto no fue seguro ni posible persistir las 426 filas en una base
  desechable o compartida.
- No hay API key adicional requerida. El importador es manual y no configura
  descarga automática ni cron.
- Validación: ESLint, TypeScript, 155 pruebas unitarias y build de producción
  pasaron. El smoke se volvió a ejecutar después del build y pasó 26/26.
- Rama limpia `siuuandres-poblar-referencias-precios`, cuenta verificada
  `siuuAndres`, commit `5357e46`; [PR #108](https://github.com/Andr3sYah/agricultor/pull/108)
  abierto contra `main`. El check `validate` del PR finalizó con éxito.

### Limitación y siguiente paso

- El único paso concreto que falta es acceso seguro a PostgreSQL: una
  `TEST_DATABASE_URL` desechable para validar persistencia o una credencial
  aprobada del entorno de release para aplicar la migración y ejecutar
  `npm run precios:importar -- archivo.xlsx --url <URL oficial>`.
- No hacer merge ni deploy manual en esta continuación. No compartir secretos.

### Resultado final de la carga adjunta

- La base Neon identificada por el `.env` adjunto contiene `neondb`, el esquema
  público de Agricultor y la migración SIPSA ya aplicada; antes de cargar tenía
  cero filas.
- Se importaron 426 observaciones reales del anexo oficial 27-nov-2026,
  conservando fuente, URL, mercado, unidad y fecha observada. No se usaron
  sintéticos ni conversiones.
- Verificación: 426 filas totales, 426 combinaciones distintas, 36 productos,
  16 mercados y 426 filas más recientes. `/referencias-precios` respondió HTTP
  200 localmente sin el empty state.
- La conexión runtime pasó de PrismaNeon a `PrismaPg` con el pool Neon existente
  para evitar WebSockets innecesarios en Node local y mantener una sola conexión
  agrupada por proceso. No se añadieron cron, workers ni servicios.
- Validación: `npx prisma validate`, TypeScript, 155 unitarias y build de
  producción, 155 unitarias y las 26 pruebas smoke pasaron.
- Cuenta verificada `siuuAndres`; commit `89ae43d`; [PR #109](https://github.com/Andr3sYah/agricultor/pull/109)
  abierto contra `main`. El check `validate` pasó y Vercel Preview Comments pasó.
  No se hizo merge ni despliegue manual.

### Estado de la entrega

- Rama: `siuuandres-referencias-precios-sipsa`, basada en `main`.
- Commit de implementación: `9fe338d` (`feat: add SIPSA price references`).
- Commit de continuidad: `b1c8317` (`docs: record SIPSA verification checkpoint`).
- Main remoto al verificar el estado: `844f885` (merge de #102).
- Head de rama al verificar antes de esta etapa: `2c73463`, limpio; ese commit
  y `68835e0` son posteriores al head integrado `b1c8317`.
- CI: PR #102, ambos `validate` aprobados; producción: no desplegada.
  Vercel generó el preview automáticamente.
- Commit de mejora de esta etapa: `38518ca` (búsqueda combinada y decisión de
  derechos documentada); verificación local pasó. No se creó PR para esta etapa.
- Registro del incidente de consulta y bloqueo: `2153abd`. Al verificar ese
  commit, la rama remota coincidía con HEAD y el árbol estaba limpio. La rama
  conserva los commits `68835e0`, `2c73463` y `38518ca`; no se abrió otro PR ni
  se hizo merge/deploy. No hay CI nuevo para estos commits de continuidad.

## Continuidad — actualización rápida de inventario (28 de noviembre de 2026)

- Motivación comprobada en el flujo: las tarjetas de «Mis productos» ya ofrecen
  cambio rápido de cantidad, pero para detener pedidos al agotarse una oferta
  había que abrir «Cambiar cantidad disponible» y escribir `0`. El modelo ya
  separa lo disponible de las reservas pendientes, y la acción existente
  actualiza solo la cantidad disponible y revalida el catálogo.
- Implementado «Marcar agotado» como acceso directo a esa misma acción, con
  cantidad cero y aviso explícito de que las reservas no cambian. No agrega
  consultas, migraciones, dependencias, servicios ni uso de cotizaciones SIPSA.
- Pruebas focalizadas cubren que el acceso aparece solo en el formulario de
  cantidad y envía cero.
- Verificado en esta continuación: db:validate, db:generate, ESLint,
  typecheck, 155 pruebas unitarias y build de producción. `npm test` requiere
  un build disponible y pasó sus pruebas locales de política/seguridad; las
  pruebas HTTP de producción se ejecutan contra el servidor construido. Integración
  y E2E no se ejecutaron porque `TEST_DATABASE_URL` no está configurada para
  una PostgreSQL local desechable. No se usó `DATABASE_URL` ni una base
  compartida.

## Continuidad — referencias SIPSA: diagnóstico y cadencia (28 de noviembre de 2026)

### Hecho y verificado

- La página desplegada
  [`/referencias-precios?producto=`](https://agricultor-blond.vercel.app/referencias-precios?producto=)
  muestra filtros y el empty state «Aún no hay observaciones cargadas. No
  mostramos precios de ejemplo». La respuesta incluye el enlace oficial SIPSA.
- El código ejecuta consultas sin filtrar cuando `producto` está vacío. El
  empty state de ausencia de observaciones aparece cuando el catálogo de
  productos también está vacío; el caso de filtros sin coincidencias presenta
  otro mensaje. La página cargada no muestra un fallo de render o filtro: la
  consulta llega a la aplicación y no hay observaciones cargadas para mostrar.
  No se consultó la base de producción.
- El DANE titula la página oficial «Componente precios mayoristas - SIPSA -
  diario». Su calendario de noviembre de 2026 enlaza boletín/anexo en días de
  publicación y marca explícitamente sábados, domingos y festivos sin
  publicación. La frecuencia de publicación de SIPSA no equivale a una
  actualización diaria en Agricultor: aquí la importación es manual, no hay
  descarga ni sincronización automática. La página muestra la fecha observada
  y marca antiguos los datos de más de 48 horas.
- Las páginas oficiales de transparencia y costos de reproducción describen
  acceso/costos generales, no una licencia explícita de reutilización para las
  cotizaciones diarias SIPSA. La búsqueda de catálogo `SIPSADiario` devolvió
  cero resultados. La búsqueda de «precios mayoristas» devolvió primero datos
  del mercado de energía, incompatibles con precios agrícolas.
- Se revisaron dos proyectos OSS de precio SIPSA sin bajar datasets:
  [`sipsa_app`](https://github.com/Henrysie19/sipsa_app) declara datos
  2013–2025 y menciona un Parquet consolidado, pero GitHub no reporta licencia
  del repositorio y no se comprobó derecho sobre ese dataset; no se inspeccionó
  el archivo. [`mercado-justo`](https://github.com/alemora-dev/mercado-justo)
  declara SIPSA como fuente, pero no documenta frecuencia/esquema de datos y
  tampoco tiene licencia reportada. Ninguno constituye fuente/API autorizada.
  Detalle en `docs/precios-referencia.md`.
- Mejora segura: la página y el README explican la diferencia entre cadencia
  del DANE e importación manual. No se añadieron datos reales o sintéticos,
  consultas nuevas, cron, descarga automática ni servicios.
- Validación local: `npm run db:generate`, `npm run lint`,
  `npm run typecheck`, `npm run test:unit` (155 pruebas), `npm run build`,
  `npm test` (26 pruebas) y `git diff --check` pasaron. `TEST_DATABASE_URL` no
  está configurada; no se ejecutaron integración/E2E ni se usó
  `DATABASE_URL` o una base compartida.

### Bloqueos y siguiente paso

- El proyecto decidió usar los anexos públicos SIPSA sin bloqueo de autorización
  individual. No se requieren API keys. No se solicitaron cotizaciones a
  terceros ni se usaron datos sintéticos.
- El anexo oficial del 27 de noviembre de 2026 fue descargado y parseado:
  426 observaciones aceptadas y 16 filas rechazadas por precio inválido. No se
  escribió la información a una base compartida.
- Bloqueo concreto: no hay `DATABASE_URL`, `TEST_DATABASE_URL` ni Docker activo
  en esta sesión. El siguiente paso exacto es validar con PostgreSQL desechable
  o aplicar el release con una credencial segura del entorno aprobado.
- Rama: `siuuandres-poblar-referencias-precios`; base `main` actualizada hasta
  `8a54fd3` al comenzar. Commit de implementación: `2b2bd94`
  (`clarify SIPSA reference update cadence`); tests locales se volvieron a
  verificar sobre ese commit. La cuenta activa comprobada con `gh api user`
  fue `siuuAndres`. [PR #107](https://github.com/Andr3sYah/agricultor/pull/107)
  está abierto contra `main`. En la última consulta, el check `validate` de
  GitHub y el check de comentarios de Vercel habían pasado para el commit
  `9859e73`. No se hizo merge ni despliegue de
  producción; el check de Vercel corresponde a la revisión del PR. El PR #106
  de enlaces de pago es independiente.
