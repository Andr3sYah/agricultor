# Referencias de precios mayoristas SIPSA

## Alcance

La página pública `/referencias-precios` presenta la última observación por
producto, variedad o presentación exacta, mercado y unidad. Permite filtrar por
nombre, variedad, presentación, mercado, fechas y antigüedad; pagina los
resultados en PostgreSQL. Un dato de más de 48 horas se identifica como
antiguo. Si no hay observación para una combinación, no se completa con otro
producto, mercado, fecha o unidad.

La consulta desde el formulario de producto es un enlace de solo lectura. No
hay casilla de consentimiento, autocompletado del precio propio ni actualización
automática. Se conservan las columnas antiguas `priceReferenceEnabled` y
`priceReferenceConsentAt` para compatibilidad con productos ya guardados; la
consulta nueva no las lee ni las modifica.

## Fuente inspeccionada

- Página oficial: [DANE, componente de precios mayoristas SIPSA](https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas).
- Anexo comprobado: [27 de noviembre de 2026, XLSX diario](https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx).
- El anexo contiene una hoja «Boletín diario», fecha «Viernes 27 de noviembre
  de 2026», grupos de productos, nombres publicados, mercados en columnas
  alternas de «Precio» y «Var %», y precios en pesos por kilogramo. Presenta
  16 mercados; los nombres de producto conservan variedades o presentaciones
  tal como aparecen (por ejemplo, «Papa negra*» y «Papa  criolla»). `n.d.` se
  trata como observación ausente. El porcentaje de variación no se importa.
- El XLSX diario publica un precio por producto y mercado, no límites mínimo y
  máximo. El importador admite un archivo tabular compatible que publique ambos
  límites; en ese caso guarda y muestra el rango. No convierte unidades ni
  presupone equivalencias.

## Reutilización y datos

La página del boletín enlaza los archivos, pero no se encontró en ella una
licencia o condición explícita de reutilización del anexo. La sección oficial
de [Transparencia y acceso a la información pública](https://www.dane.gov.co/index.php/servicios-al-ciudadano/tramites/transparencia-y-acceso-a-la-informacion-publica)
indica cumplimiento de la Ley 1712 de 2014 y la Resolución 1519 de 2020, pero
eso no aclara por sí solo las condiciones de reutilización de este archivo.
Hasta confirmar esas condiciones, no se importan ni publican las cotizaciones
reales del ejemplo. Las pruebas generan archivos sintéticos en memoria y no
crean datos de demostración en la base.

El producto conserva etiqueta, grupo, variedad/presentación si vienen en
columnas separadas, mercado, unidad fuente, fecha observada, valor o rango,
fuente y URL. La fuente se atribuye como «DANE - SIPSA». Antes de cargar datos
reales en una base compartida, confirmar con el DANE las condiciones de
reutilización y documentar la atribución o restricciones aplicables.

## Importación manual

La importación no descarga archivos, no se ejecuta en cron y no forma parte del
build ni del runtime de Vercel. El operador descarga el anexo desde DANE y
proporciona su URL oficial exacta:

```bash
npm run precios:importar -- archivo.xlsx --url https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx
```

El comando acepta XLSX de hasta 25 MB y requiere `DATABASE_URL` en el entorno
del operador. No lo ejecutes contra una base compartida hasta resolver el punto
de reutilización. Cada fila/precio se valida; el resumen indica importados,
duplicados y rechazados. La identidad de una observación se forma con fuente,
producto, variedad, presentación, mercado, unidad y fecha. Repetir el archivo
no duplica filas; si una cotización del mismo identificador cambia en el anexo,
se actualiza el registro.

La migración `20261128000000_sipsa_price_references` crea la tabla y un índice
que ordena los filtros de producto y mercado junto con las claves de la última
observación. Como las migraciones no se aplican automáticamente en Vercel, se
debe usar el flujo de release aprobado antes de desplegar código que consulte
esta tabla.
