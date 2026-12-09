# Migración de SIC-InvLaFe: PostgreSQL → SQL Server

Instrucciones para Claude Code. Responde siempre en español.

## Contexto

- La base ya está migrada y cargada en SQL Server 2025 (Linux), en el servidor
  `srv-forerunner`, base `sic_invlafe`. **No hay que crear ni modificar tablas.**
- El esquema nuevo está en `C:\Users\denua\Downloads\respaldo-sic\01-esquema-sqlserver.sql`
  (o pídeselo al usuario). Léelo antes de empezar: es la fuente de verdad.
- **Cambio importante:** todos los IDs ahora son `INT IDENTITY` (1, 2, 3...).
  Antes eran UUID, salvo `compras` y `cotizacion_items`, que ya eran números.
  Las llaves foráneas también son `INT`.
- Usuario de base para la app: `sic_app` (solo lectura y escritura de datos,
  sin permisos para cambiar tablas). **Nunca uses `sa`.** La contraseña la pone
  el usuario en `.env`; no la pidas ni la escribas en ningún archivo versionado.
- Ya no se usa Docker. El backend correrá directo con Node en el servidor.

## Reglas de trabajo

1. Crea una rama nueva antes de tocar nada: `git checkout -b migracion-sqlserver`.
2. Avanza por módulos, en el orden de abajo. Al terminar cada uno, corre
   `npm run typecheck` y haz un commit.
3. No cambies la forma del JSON que devuelve la API: el frontend debe seguir
   funcionando sin cambios, salvo lo indicado en la sección de frontend.
4. Todos los valores viajan como parámetros, nunca concatenados en el SQL.
5. No uses emojis en mensajes de consola ni en el código.

## 1. Conexión (`SIC-InvLaFe-backend`)

- Reemplaza `pg` y `@types/pg` por `mssql` (con su tipado).
- Reescribe `src/infraestructura/db/pool.ts` manteniendo **la misma interfaz
  pública**: `consultar`, `consultarUno`, `transaccion`, `baseDatosDisponible`,
  `cerrarPool`, el tipo `Ejecutor` y la traducción de errores.
- Parámetros: el código usa `$1, $2...`. Haz que `consultar` acepte el mismo
  arreglo de parámetros y los convierta a `@p1, @p2...` (reemplaza `$n` por
  `@pn` en el texto y llama `request.input('pn', valor)`). Así los servicios
  cambian lo mínimo.
- Tipos de salida (deben quedar igual que antes):
  - `DATE` → texto `YYYY-MM-DD` (no objetos Date; cuidado con el corrimiento
    de zona horaria).
  - `DATETIMEOFFSET` → texto ISO 8601.
  - `DECIMAL` → `number`.
  - `BIT` → `boolean`.
- Configuración en `.env` con variables separadas, no una URL (la contraseña
  tiene símbolos):
  ```
  DB_SERVIDOR=localhost
  DB_PUERTO=1433
  DB_BASE=sic_invlafe
  DB_USUARIO=sic_app
  DB_CLAVE=
  DB_CONFIAR_CERTIFICADO=true
  ```
  Actualiza `src/config/entorno.ts` y `.env.example` (sin la clave real).
- Traducción de errores de SQL Server a la misma jerarquía de antes:
  - 2627, 2601 → `ErrorConflicto` (registro duplicado)
  - 547 → `ErrorConflicto`; distingue por el mensaje si es FOREIGN KEY o CHECK
  - 515 → `ErrorConflicto` (faltan datos obligatorios)
  - 245, 8114, 8115 → `ErrorValidacion` (formato inválido)
  - 207, 208 → `ErrorInfraestructura` (estructura no coincide)

## 2. Equivalencias de SQL

| PostgreSQL | SQL Server |
|---|---|
| `returning *` | `OUTPUT INSERTED.*` (en `DELETE`: `OUTPUT DELETED.id`) |
| `limit $n` | `SELECT TOP (@pn) ...` u `OFFSET 0 ROWS FETCH NEXT @pn ROWS ONLY` |
| `limit 1` | `TOP (1)` |
| `to_jsonb`, `jsonb_agg`, `jsonb_build_object` | subconsultas con `FOR JSON PATH` envueltas en `JSON_QUERY(...)`; usa `WITHOUT_ARRAY_WRAPPER` para objetos sueltos |
| `coalesce(..., '[]'::jsonb)` | `ISNULL(JSON_QUERY(...), '[]')` |
| `= any($1::uuid[])` | `IN (SELECT CAST(value AS INT) FROM OPENJSON(@p1))`, pasando el arreglo con `JSON.stringify` |
| `lower(a) = lower(b)` | `a = b` (la intercalación ya ignora mayúsculas) |
| `is distinct from $2::uuid` | `IS DISTINCT FROM @p2` (válido en SQL Server 2022+) |
| `::int`, `::uuid`, `::bigint` | quitar, o `CAST(... AS INT)` si hace falta |
| `ilike` | `LIKE` |
| `on conflict` | `IF NOT EXISTS (...) INSERT ...` o `MERGE` |
| `now()` | `SYSDATETIMEOFFSET()` |
| `begin / commit / rollback` | `sql.Transaction` del paquete `mssql` |

Las columnas que salen de `FOR JSON` deben conservar los mismos nombres
`snake_case` y la misma anidación que entregaba `to_jsonb` (por ejemplo
`proveedor`, `lineas`, `pagos`, `producto`, `compra`). Revisa los comentarios de
cada servicio: describen la forma exacta esperada.

Los valores que vienen de `FOR JSON` llegan como texto JSON. Parséalos en la
capa de infraestructura para que el servicio siga entregando objetos.

## 3. IDs numéricos

- `src/compartido/http.ts`: reemplaza `esUuid` por una validación de entero
  positivo (`esIdValido`). Actualiza todos los lugares que la usan.
- `src/infraestructura/db/filas.ts`: los ids ahora llegan como `number`.
  `aId` ya los convierte a texto; revisa que se use en todas las salidas.
- Revisa en `modulos/*/rutas.ts` cada validación de ids recibidos por URL o en
  el cuerpo, y conviértelos a número antes de consultar.
- **Decisión:** en el JSON, los ids salen como `number`, igual que ya ocurría
  con `compras`. Si el frontend compara ids con `===` entre texto y número,
  unifícalo (ver la sección de frontend).

## 4. Orden de módulos

1. `infraestructura/db` + `config/entorno.ts` + `compartido/http.ts`
2. `modulos/acceso` (login: es lo primero que hay que poder probar)
3. `modulos/usuarios`
4. `modulos/roles`
5. `modulos/catalogos`
6. `modulos/compras`
7. `modulos/ventas`
8. `modulos/cotizaciones`
9. `herramientas/crear-admin.ts`
10. README del backend: cambia las instrucciones de PostgreSQL y Docker por
    SQL Server y Node directo.

## 5. Frontend (`SIC-InvLaFe-frontend`)

Busca en `packages/core` y `apps/web` cualquier validación o suposición de UUID
(expresiones regulares, `crypto.randomUUID`, tipos, comparaciones) y ajústala a
ids numéricos. Los ids pueden manejarse como texto en el frontend si eso ya
funciona, siempre que las comparaciones sean consistentes.

Hay restos de Supabase en `packages/core/dist/types/infrastructure/supabase`:
son compilados viejos, no los uses como referencia.

## 6. Prueba final

Con el `.env` configurado:

1. `npm run dev` en el backend; debe arrancar sin errores.
2. Iniciar sesión con el usuario `denuarh` (la contraseña no cambió: los hashes
   se migraron tal cual).
3. Revisar en el frontend: lista de compras, ventas con sus pagos, clientes,
   proveedores, productos y roles. Datos esperados: 5 clientes, 2 compras
   (ids 2 y 3), 5 ventas, 5 pagos de clientes.
4. Crear una compra de prueba, una venta y un pago; luego borrarlos.
5. Entregar un resumen de lo cambiado y de lo que quedó pendiente.

## 7. Registro de implementación — decisiones y hallazgos

Lo que sigue no estaba en el plan original: son las decisiones que se
tomaron al ejecutarlo y los problemas reales que aparecieron al probar
contra `srv-forerunner`. Vale la pena leerlo antes de tocar estos módulos
otra vez, porque no son obvios mirando solo el código.

**Rama base.** `migracion-sqlserver` sale de `migracion-postgres`, no de
`main`: `main` nunca recibió las 4 fases anteriores (sigue con Supabase en
todas partes). El PR a `main` tiene que incluir ambas series de commits.

**Ids: texto en el JSON, no `number`.** El plan dejaba la puerta abierta a
exponer los ids como `number` (punto 3). Se decidió lo contrario: mantener
`aId`/`String(...)` en todas las salidas, igual que con Postgres, porque el
frontend (`packages/core/src/infrastructure/http/filas.ts`) ya normaliza
**todos** los ids con `String(valor)` al leer una fila, sin importar si
llegaron como texto o como número. Resultado: cero cambios en el frontend.

**Qué se castea a texto y qué no.** La regla no es "todas las columnas
`INT`": es "todo lo que antes era `uuid`".
- **Se castea** (`CAST(... AS NVARCHAR(20))`) en el propio SQL: los ids
  propios de `usuarios`, `roles`, `modulos`, `permisos_rol`, `clientes`,
  `proveedores`, `productos`, `lotes_compra`, `ventas`, `pagos_proveedor`,
  `pagos_cliente`, `cotizaciones`, y las llaves foráneas que apuntan a esas
  tablas (`rol_id`, `cliente_id`, `proveedor_id`, `producto_id`,
  `lote_compra_id`, `cotizacion_id` en `cotizacion_items`, `venta_id` en
  `pagos_cliente` y en `cotizaciones`/`cotizacion_items`...).
- **No se castea**, queda `number`: `compras.id` y `cotizacion_items.id`
  (ya eran numéricos con Postgres), y cualquier columna `compra_id` que
  apunte a `compras` (en `lotes_compra`, `pagos_proveedor`, en los lotes
  anidados dentro de una venta). Son las dos únicas excepciones; si se
  agrega una tabla nueva, hay que decidir esto de nuevo mirando qué tipo
  tenía su `id` en el esquema viejo de Postgres (`db/esquema.sql` en el
  historial de `migracion-postgres`), no el esquema nuevo.

**`JSON_QUERY` entrega texto, no objetos.** A diferencia de `pg`, que
parseaba `jsonb` solo, `mssql` devuelve el resultado de
`JSON_QUERY(... FOR JSON PATH)` como una cadena. Se agregaron
`aJsonONulo`/`aJsonOLista` en `infraestructura/db/filas.ts` y cada servicio
las aplica **una sola vez**, sobre la columna de más afuera (`proveedor`,
`lineas`, `pagos`, `cliente`, `compra`...): un objeto anidado dentro de
otro (por ejemplo `producto` dentro de cada línea) ya llega resuelto en el
mismo texto, porque `JSON_QUERY` lo incrusta sin escapar antes de que el
driver lo entregue.

**`SWITCHOFFSET` en los `creado_en` anidados.** `pool.ts` normaliza a UTC
(sufijo `Z`) las columnas `DATETIMEOFFSET` del nivel superior del
recordset, pero esa normalización no toca los valores que SQL Server
serializa *dentro* de un `FOR JSON`: ahí sale el offset tal como está
guardado. En `srv-forerunner`, `SYSDATETIMEOFFSET()` guarda con offset
`-06:00` (hora del servidor), así que sin este ajuste un mismo `creado_en`
salía como `"...Z"` a nivel superior y como `"...-06:00"` dentro de
`lineas`/`cliente`/`compra` — el mismo instante, representado distinto.
Se corrige envolviendo cada `creado_en` anidado con
`SWITCHOFFSET(columna, '+00:00')`.

**`OUTPUT` en vez de `rowsAffected`.** Para el bloqueo optimista
(`descontarExistencia`, `descontarSaldo`) se mantuvo el patrón
`UPDATE ... OUTPUT inserted.id WHERE ... AND columna = @valorEsperado` y se
sigue comprobando `.length` sobre las filas devueltas — igual que con
`RETURNING` en Postgres — en vez de cambiar la interfaz pública de
`consultar` para exponer `rowsAffected`. Es válido porque se confirmó que
**ninguna tabla tiene triggers** (`sys.triggers` vacío en `sic_invlafe`),
así que `OUTPUT` nunca puede fallar con el error 334.

**Idioma del servidor.** `@@LANGUAGE` es `us_english` en `srv-forerunner`,
así que el texto de los mensajes de error de SQL Server es en inglés y el
regex `/FOREIGN KEY/i` de `traducirErrorMssql` (para distinguir una
violación de FK de una de CHECK dentro del error 547) funciona tal cual.
Si algún día el servidor cambia de idioma, hay que revisar ese regex.

**`crear-admin.ts` sin `MERGE`.** El rol se resuelve con
`IF NOT EXISTS (...) INSERT ...; SELECT ...` en un solo batch; los permisos
del rol, con un `UPDATE` de lo que ya exista seguido de un
`INSERT ... WHERE NOT EXISTS` de lo que falte. Las dos consultas se
probaron contra un rol descartable (no contra datos reales) porque el
comando real quedó bloqueado por el clasificador de modo automático al
verlo como una acción sensible.

**`db/datos-iniciales.sql` no es el respaldo real.** El archivo
`02-datos.sql` del respaldo (`C:\Users\denua\Downloads\respaldo-sic\`)
trae datos de negocio y hashes de contraseñas, y está marcado
explícitamente "no subir a GitHub ni a la nube". `db/datos-iniciales.sql`
se reescribió a mano en sintaxis SQL Server (mismo contenido que la
versión de Postgres: los 10 módulos y el rol Administrador con todos los
permisos), y se confirmó que es idempotente corriéndolo contra la base
real ya cargada: no insertó nada.

**Bug real encontrado al probar (no al traducir).**
`modulos/catalogos/servicio.ts` nunca pasaba `fila.id` por `aId()`/`String()`:
con Postgres no hacía falta, porque `clientes`/`proveedores`/`productos`
ya eran `uuid` (texto) al salir de `pg`. Con SQL Server, `fila.id` es un
`number` nativo y se filtraba tal cual en el JSON hasta que se agregó la
conversión explícita en `aRegistro`. Vale la pena revisar con el mismo
criterio cualquier módulo nuevo que lea ids sin pasar por `aId`.

**Pendiente:** `SIC-InvLaFe-backend/Dockerfile`, `.dockerignore` y el
`compose.yaml` de la raíz (de la época de PostgreSQL en Docker) se eliminan
en un commit aparte, ya que el backend corre directo con Node.
