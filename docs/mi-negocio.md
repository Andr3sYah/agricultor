# Mi negocio | Plan de trabajo

El productor debe poder cotizar en la finca, registrar una venta en la plaza y saber cuánto le falta cobrar. Se entregará por etapas. Cada entrega tendrá una prueba reproducible y un PR revisable. El estado de la lista indica qué funciona en la rama, no qué está desplegado en producción.

## 1. Herramientas de consulta sin migraciones

- [ ] Abrir Mi negocio desde Mi cuenta. Solo el productor autenticado puede consultar sus datos. Conservar los accesos actuales.
- [ ] Cotizar varios productos del inventario, incluidos los de precio a convenir. Permitir modificar cantidad y precio, agregar flete, descuento en pesos, destinatario opcional y vigencia. Mostrar unidades originales, subtotal por producto y total en COP. No asumir el peso de un bulto. Usar la hora de Colombia.
- [ ] Ofrecer vista imprimible para guardar PDF y mensaje de WhatsApp revisable. Excluir inventario, contactos privados y datos de otros clientes. Advertir que la cotización no reserva existencias. La primera versión usa memoria de la pestaña y no genera facturas.
- [ ] Mostrar existencias bajas por unidad con umbral elegido en pantalla. Generar un QR local de la tienda solo para perfiles públicos, sin enviar el enlace a un proveedor.
- Comprobar en 320 y 1280 px. Tres bultos a $80.000, dos canastillas a $45.000, diez kilos a $2.500 y $20.000 de flete suman $375.000. Probar decimales, duplicados, descuentos excesivos, agotados, inventario vacío, privacidad y ausencia de cambios en pedidos y stock.

## 2. Registrar ventas externas y convertir cotizaciones

- [ ] Registrar canal (plaza, finca, WhatsApp u otro), fecha, medio de pago, valor recibido, cliente opcional en ventas de contado y líneas con nombre, unidad y precio históricos. Ofrecer «Convertir en venta» con confirmación explícita y revisión de existencias actuales.
- [ ] Separar ventas externas de pedidos de la plataforma. Guardar cabecera y líneas en una transacción con clave única por vendedor y operación. Recalcular totales en servidor. Validar propiedad y unidad. Descontar solo disponibilidad suficiente, sin tocar reservas. Ordenar las actualizaciones por ID para disminuir conflictos.
- [ ] Al anular, registrar la reversión una sola vez. Exigir revisión si cambió la unidad o hay abonos. No borrar el historial.
- Probar doble toque, reconexión, dos ventas por la última unidad y una venta que compite con un pedido. Si una línea falla, no debe cambiar ninguna. Un pedido ya aceptado no se vuelve a descontar.

## 3. Clientes, fiados y abonos

- [ ] Directorio privado por productor con búsqueda y archivo de clientes. Pedir un cliente para ventas a crédito. Mantener la relación con las ventas al archivar.
- [ ] Calcular el saldo como total menos pagos confirmados. Registrar abonos con fecha y referencia única, validar en transacción y evitar sobrepagos. Preparar recordatorio de WhatsApp solo por acción manual del titular.
- Probar saldo inicial de $300.000, abono de $100.000 y saldo de $200.000. Repetir el abono con la misma referencia no cambia el saldo. Probar acceso cruzado entre dos vendedores y ausencia de información privada en páginas públicas.

## 4. Caja, resumen de ventas y reportes

- [ ] Libro de ingresos y gastos por categoría, periodo y cultivo. Separar ventas, dinero cobrado, saldo por cobrar, gastos y flujo neto. Distinguir cobros de pedidos de cobros externos. No registrar como ingreso un pedido pendiente ni contar un abono dos veces.
- [ ] Resumen diario y mensual con filtros de fechas en America/Bogota, productos vendidos por unidad y exportación CSV protegida contra fórmulas. Enlazar los reportes de despacho existentes.
- Verificar el cierre de mes y que los totales coincidan con las operaciones de origen, incluidos anulaciones, fletes, descuentos y cobros parciales.

## 5. Planificación agrícola y seguimiento

- [ ] Reutilizar la agenda para un calendario de cosechas con fechas estimadas por el productor, cantidad esperada y unidad. La estimación no incrementa el inventario automáticamente.
- [ ] Ampliar la calculadora para comparar escenarios de rendimiento, merma, transporte y precio. Mostrar costo unitario, punto de equilibrio y margen. Comparar solo unidades equivalentes. Las referencias SIPSA deben conservar fecha y mercado.
- [ ] Permitir guardar umbrales por producto y avisar una vez al cruzar el mínimo. Reutilizar avisos internos antes de considerar tareas programadas.
- Probar fin de mes, ausencia de cosechas, merma, cero unidades vendibles y cambios repetidos de stock.

## Controles para cada entrega

1. Revisar main y el esquema antes de editar. Mantener permisos en el servidor. Los precios y cantidades enviados por el navegador se consideran entradas sin validar.
2. Usar PostgreSQL local desechable para probar migraciones y concurrencia. Antes de migrar Neon, comprobar recuperación disponible, comparar conteos y relaciones, y desplegar cambios aditivos compatibles. Evitar reinicios de base y borrados. Confirmar el esquema antes de activar funciones nuevas.
3. Limitar columnas, paginar historiales, medir consultas e índices por propietario y fecha. Evitar servicios de pago, envíos automáticos y archivos PDF almacenados. El volumen real determina si hace falta ampliar los planes.
4. Ejecutar pruebas de cálculo, integración, navegador móvil y escritorio, compilación y regresión de catálogo, perfiles, inventario, agenda, pedidos y pagos. Documentar qué se simuló. Si falla una operación financiera, detener la entrega y conservar los registros.
5. Tras publicar, hacer lecturas de comprobación y revisar errores. Si hay fallos, desactivar la entrada afectada sin eliminar datos.

Como referencias funcionales se consultaron [ERPNext](https://github.com/frappe/erpnext/tree/develop/erpnext/selling/doctype/quotation) y [Dolibarr](https://github.com/Dolibarr/dolibarr/tree/develop/htdocs/comm/propal). La implementación utiliza los modelos y reglas propios de Agricultor.
