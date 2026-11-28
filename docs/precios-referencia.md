# Referencias de precios mayoristas SIPSA

## Alcance

La página pública `/referencias-precios` presenta la última observación por
producto, variedad o presentación exacta, mercado y unidad. Permite filtrar por
nombre, variedad, presentación, mercado, fechas y antigüedad; pagina los
resultados en PostgreSQL. El campo combinado de búsqueda revisa el nombre del
producto y también las columnas separadas de variedad y presentación; los
filtros específicos se conservan. Un dato de más de 48 horas se identifica
como antiguo. Si no hay observación para una combinación, no se completa con
otro producto, mercado, fecha o unidad.

La consulta desde el formulario de producto es un enlace de solo lectura. No
hay casilla de consentimiento, autocompletado del precio propio ni actualización
automática. Se conservan las columnas antiguas `priceReferenceEnabled` y
`priceReferenceConsentAt` para compatibilidad con productos ya guardados; la
consulta nueva no las lee ni las modifica.

## Fuente inspeccionada

- Página oficial: [DANE, componente de precios mayoristas SIPSA](https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas).
- La página oficial se titula «Componente precios mayoristas - SIPSA - diario».
  Su calendario de noviembre de 2026 muestra boletines y anexos en días de
  publicación, y marca explícitamente sábados, domingos y festivos sin
  publicación. La frecuencia de la fuente no implica actualización automática
  en Agricultor.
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

## Reutilización y datos — revisión del 28 de noviembre de 2026

No se encontró una licencia o permiso explícito aplicable al anexo diario de
precios:

- La [página del componente mayorista SIPSA](https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas)
  publica enlaces a boletines y anexos diarios, pero no muestra términos de
  licencia o reutilización junto a esos enlaces.
- La [sección de transparencia del DANE](https://www.dane.gov.co/index.php/servicios-al-ciudadano/tramites/transparencia-y-acceso-a-la-informacion-publica)
  declara que publica información en cumplimiento de la Ley 1712 de 2014 y la
  Resolución 1519 de 2020; esa declaración general no nombra una licencia para
  este anexo.
- La página del DANE sobre [costos de reproducción](https://www.dane.gov.co/index.php/servicios-al-ciudadano/tramites/transparencia-y-acceso-a-la-informacion-publica/costos-de-reproduccion-de-la-informacion-publica-con-su-respectiva-motivacion)
  dice que la información producida no tiene costo, salvo procesamientos a la
  medida y publicaciones con costos de reproducción. Trata costos de acceso o
  reproducción, no concede por sí misma permiso para republicar o reutilizar
  cotizaciones.
- La página de [instrumentos de gestión de información](https://www.dane.gov.co/index.php/servicios-al-ciudadano/tramites/transparencia-y-acceso-a-la-informacion-publica/instrumentos-de-gestion-de-informacion-publica)
  enlaza el Esquema de publicación 2026, pero su descripción pública no
  establece condiciones de licencia para los anexos SIPSA.
- Como comprobación adicional de catálogo, las búsquedas oficiales del portal
  de [Datos Abiertos Colombia](https://www.datos.gov.co/) para
  [`SIPSADiario`](https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&search_context=www.datos.gov.co&q=SIPSADiario&limit=5)
  y
  [`precios mayoristas diarios`](https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&search_context=www.datos.gov.co&q=precios%20mayoristas%20diarios&limit=5)
  no devolvieron conjuntos. La búsqueda más amplia de SIPSA devolvió
  [registros geográficos de abastecimiento de 2013](https://www.datos.gov.co/d/5cz8-qmh5),
  no el boletín diario de precios; su campo de licencia está vacío. Ese
  resultado no determina los derechos del anexo diario.

**Decisión operativa:** las páginas oficiales hacen público el anexo diario,
por lo que el proyecto puede importar manualmente las cotizaciones visibles en
esos anexos sin esperar autorización individual. Se conserva la atribución
«DANE - SIPSA», la URL exacta, el mercado, la unidad y la fecha observada.
No se fabrican valores ni se inferen equivalencias. Las pruebas siguen usando
fixtures sintéticos en memoria y no crean datos de demostración en la base.

## Cadencia de publicación frente a actualización de Agricultor

La [página oficial SIPSA del DANE](https://www.dane.gov.co/index.php/estadisticas-por-tema/agropecuario/sistema-de-informacion-de-precios-sipsa/componente-precios-mayoristas)
identifica el componente como diario. En su calendario de noviembre de 2026,
los días con publicación enlazan boletín y anexo; sábados, domingos y festivos
indican expresamente que no se realiza publicación. Esto describe la cadencia
de la fuente, no la de esta aplicación.

Agricultor no descarga anexos ni se actualiza diariamente: la importación es
manual por un operador y queda detenida hasta recibir autorización escrita del
DANE para reutilizar las cotizaciones. Actualmente la página desplegada no
tiene observaciones cargadas, por lo que no hay precios ni fecha de observación
que mostrar. Cuando se autorice y se importen datos, la tabla muestra la fecha
observada y marca como antiguo lo que tenga más de 48 horas; no se debe
presentar como precio actual por el solo hecho de que SIPSA publique a diario.

**Siguiente paso operativo:** el proyecto procederá con anexos públicos oficiales
sin esperar autorización individual adicional. Un operador debe disponer de una
base desechable o una credencial segura del release aprobado para aplicar la
migración y ejecutar el importador manual. No configurar cron ni descarga
automática.

## Alternativas open source y catálogos revisados

Se revisaron metadatos de repositorios y catálogos, no archivos de cotizaciones.
La licencia del software se comprobó por separado de los derechos de cualquier
dataset que el proyecto pueda incluir o consultar:

| Candidato | Evidencia revisada | Evaluación para Agricultor |
| --- | --- | --- |
| [Henrysie19/sipsa_app](https://github.com/Henrysie19/sipsa_app) | El README describe datos SIPSA-DANE de 2013–2025 y predicciones; lista un archivo consolidado Parquet. GitHub no reporta licencia (`license: null`; endpoint de licencia 404) y el repositorio no muestra archivo `LICENSE`. | Contexto colombiano y mayorista plausible, pero no hay licencia del código ni permiso de reutilización del dataset verificado. La fecha final 2025 tampoco sirve como fuente actual en noviembre de 2026. No se descargó ni inspeccionó el Parquet. Sin API documentada. No reutilizar. |
| [alemora-dev/mercado-justo](https://github.com/alemora-dev/mercado-justo) | El README declara SIPSA como fuente; GitHub no reporta licencia (`license: null`; endpoint de licencia 404) y no muestra archivo `LICENSE`. No documenta cadencia, esquema de productos/unidades ni endpoint de datos. | No acredita licencia del código ni derechos del dato subyacente; tampoco permite verificar fecha, granularidad o compatibilidad. No reutilizar ni tratar la afirmación «open data» como autorización suficiente. |
| [Catálogo de Datos Abiertos Colombia: búsqueda `SIPSADiario`](https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&search_context=www.datos.gov.co&q=SIPSADiario&limit=5) | La búsqueda de catálogo devolvió cero conjuntos. | No hay un conjunto catalogado por ese identificador que sirva como endpoint con licencia/metadatos comprobables. |
| [Catálogo de Datos Abiertos Colombia: búsqueda “precios mayoristas”](https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&search_context=www.datos.gov.co&q=precios%20mayoristas&limit=5) | Los primeros resultados revisados son contratos del Mercado Mayorista de Energía y sus proyecciones; el catálogo los clasifica bajo Minas y Energía y su campo de licencia está vacío. | No corresponde a precios agrícolas ni a mercados mayoristas de alimentos; además no declara licencia. No mezclar ni reutilizar. |

El repositorio [`sipsa_app`](https://github.com/Henrysie19/sipsa_app) es un
ejemplo de software que afirma trabajar con SIPSA, no una autorización oficial
ni una API licenciada de DANE. Una licencia de código, si el autor la añadiera,
solo cubriría el código sujeto a esa licencia: no aclararía los derechos sobre
cotizaciones DANE incorporadas o derivadas. En los candidatos revisados no se
encontró una combinación verificable de licencia de código, derechos explícitos
de datos, procedencia autorizada, actualización vigente y campos comparables
para Colombia (producto/variedad/presentación, mercado, fecha y unidad).

**Conclusión sobre alternativas:** no hay una fuente alternativa abierta que
agregue seguridad o compatibilidad frente al anexo oficial SIPSA del DANE.
Mantener los datos de DANE como procedencia principal y no sustituirlos con
datasets de terceros ni datos sintéticos.

## Validación del anexo real 27 de noviembre de 2026

El 28 de noviembre de 2026 se descargó el
[anexo oficial](https://www.dane.gov.co/files/operaciones/SIPSA/anex-SIPSADiario-27nov2026.xlsx)
y se verificó localmente con el importador existente. El parser aceptó 426
observaciones reales, rechazó 16 filas por precios inválidos en el formato
publicado y no encontró duplicados dentro del archivo. Cada observación
conserva producto, mercado, unidad `kg`, fecha observada `2026-11-27`, fuente
`DANE - SIPSA` y URL oficial. No se escribió ninguna observación a una base
remota ni compartida.

La carga desplegada está bloqueada por acceso concreto a base de datos: no hay
`DATABASE_URL` ni `TEST_DATABASE_URL` configurada en esta sesión, y Docker
Desktop no está disponible. El siguiente paso exacto es una `TEST_DATABASE_URL`
desechable para validar persistencia o una credencial segura del release para
aplicar la migración y importar mediante el procedimiento manual. No se deben
compartir credenciales ni `.env` en chat.

Como incidente de verificación, el 28 de noviembre se hizo una única consulta
con `web_fetch` al [boletín oficial del 27 de noviembre de 2026](https://www.dane.gov.co/files/operaciones/SIPSA/bol-SIPSADiario-27nov2026.pdf)
para buscar avisos de derechos. La herramienta devolvió contenido PDF crudo;
no se guardó un archivo en el repositorio, no se extrajeron cotizaciones y no
se publicó dato alguno. La investigación posterior se limita a páginas
oficiales de política y metadatos de catálogo.

El producto conserva etiqueta, grupo, variedad/presentación si vienen en
columnas separadas, mercado, unidad fuente, fecha observada, valor o rango,
fuente y URL. La fuente se atribuye como «DANE - SIPSA».

## Carga real aplicada el 28 de noviembre de 2026

Usando el `.env` adjunto al proyecto se verificó que la base contiene el
esquema de Agricultor, la migración SIPSA aplicada y cero filas SIPSA antes
de la carga. El anexo oficial del 27 de noviembre se importó manualmente con
426 observaciones: 426 filas totales, 426 combinaciones distintas, 36 productos
y 16 mercados. La tabla no contiene sintéticos ni valores fabricados.

La ejecución local de Next.js contra esa base devolvió HTTP 200 en
`/referencias-precios` y ya no mostró el empty state. El resultado incluye
paginación y las combinaciones indexadas por producto, mercado,
variedad/presentación, unidad y fecha.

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
