# SIC-InvLaFe · Backend

API de Inversiones La Fe. Es la única pieza que habla con la base de datos
SQL Server: el frontend le pide todo a ella.

- **Inicio de sesión propio.** Correo o nombre de usuario, contraseña cifrada con
  bcrypt en `usuarios.contrasena_hash` y un token JWT firmado por el backend.
- **Todas las rutas exigen sesión**, salvo `/api/salud` y el propio inicio de
  sesión. Administrar usuarios, roles y permisos exige además el permiso de
  «Usuarios y roles».
- **Operaciones de varias filas en transacción** (una compra con sus líneas, una
  cotización con sus productos). Los descuentos de existencia y de saldo usan
  bloqueo optimista: solo se aplican si el valor sigue siendo el que se leyó.

---

## Desarrollo

```bash
npm install
cp .env.example .env      # y rellena los valores
npm run dev               # http://localhost:3000
```

Comprueba que responde y que llega a la base:

```bash
curl http://localhost:3000/api/salud
# {"estado":"ok","servicio":"sic-invlafe-backend","baseDatos":"ok"}
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor con recarga automática (tsx watch). No recarga el `.env`: si lo cambias, reinicia |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm start` | Ejecuta lo compilado |
| `npm run typecheck` | Solo comprueba tipos |

Requiere Node 20.6 o superior.

---

## Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `DB_SERVIDOR` | sí | Host de SQL Server, p. ej. `srv-forerunner` |
| `DB_PUERTO` | no | Puerto de SQL Server, `1433` por defecto |
| `DB_BASE` | sí | Nombre de la base, `sic_invlafe` |
| `DB_USUARIO` | sí | Usuario de aplicación (`sic_app`). Nunca `sa` |
| `DB_CLAVE` | sí | Su contraseña. En variable separada, no en una URL, porque puede traer símbolos |
| `DB_CONFIAR_CERTIFICADO` | no | `true` para confiar en el certificado del servidor sin validarlo contra una autoridad (red interna) |
| `JWT_SECRETO` | sí | Al menos 32 caracteres aleatorios. Cambiarla cierra todas las sesiones |
| `JWT_DURACION` | no | Duración del token, `8h` por defecto |
| `CORS_ORIGENES` | no | Orígenes extra separados por comas. En desarrollo, el de Vite: `http://localhost:5173`. Las peticiones del mismo origen se aceptan siempre |
| `PORT` | no | Puerto de escucha, 3000 por defecto |
| `HOST` | no | Interfaz de escucha (p. ej. `127.0.0.1`). Sin definir escucha en todas, como siempre |
| `NODE_ENV` | no | `production` en el servidor |
| `FRONTEND_DIST` | no | Carpeta del frontend ya compilado (`apps/web/dist`). Si se indica, este mismo backend lo sirve — ver «Servidor» |

El servidor valida la configuración al arrancar y no levanta si falta algo.

---

## Base de datos

La carpeta `db/` tiene lo necesario para crear una base nueva:

| Archivo | Qué contiene |
|---|---|
| `db/esquema.sql` | Las 14 tablas, sin datos |
| `db/datos-iniciales.sql` | Los 10 módulos y el rol Administrador con todos los permisos. Se puede repetir sin duplicar nada |

Con `sqlcmd` apuntando al servidor, desde esta carpeta:

```bash
sqlcmd -S "$DB_SERVIDOR,$DB_PUERTO" -U "$DB_USUARIO" -P "$DB_CLAVE" -i db/esquema.sql
sqlcmd -S "$DB_SERVIDOR,$DB_PUERTO" -U "$DB_USUARIO" -P "$DB_CLAVE" -d sic_invlafe -i db/datos-iniciales.sql
```

`db/esquema.sql` crea la base `sic_invlafe` desde cero (la borra si ya existe),
así que normalmente solo se corre una vez, al preparar un servidor nuevo.

### El primer administrador, o recuperar su acceso

No hay recuperación por correo. Para crear el primer usuario, o para darle una
contraseña nueva al administrador si la olvida, en el servidor (ya no hace
falta Docker, el backend corre directo con Node):

```bash
node dist/herramientas/crear-admin.js --correo admin@ejemplo.com --nombre "Nombre Apellido" --usuario admin

# En desarrollo:
npx tsx src/herramientas/crear-admin.ts --correo admin@ejemplo.com
```

Imprime una contraseña temporal y marca la cuenta para que pida cambiarla en el
primer acceso. Si el correo ya existe, solo restablece la contraseña y le
devuelve el rol Administrador.

Los demás usuarios se crean y se restablecen desde la pantalla «Usuarios y
roles».

---

## Endpoints

Todos bajo `/api`. Salvo los dos primeros, exigen la cabecera
`Authorization: Bearer <token>`.

### Acceso

| Método | Ruta | Notas |
|---|---|---|
| `GET` | `/salud` | Sin sesión. Comprueba también la base |
| `POST` | `/acceso/iniciar-sesion` | Sin sesión. `{ identificador, contrasena }` → `{ sesion: { token, expiraEn, usuarioId, correo } }` |
| `GET` | `/acceso/sesion` | El usuario de la sesión actual |
| `POST` | `/acceso/cambiar-contrasena` | `{ contrasena }`. Cambia la propia y levanta el cambio obligatorio |

El inicio de sesión responde el mismo `401` si el usuario no existe o si la
contraseña es incorrecta, y está limitado a 10 intentos cada 5 minutos por IP.

### Usuarios, roles y módulos

Exigen el permiso correspondiente sobre «Usuarios y roles».

| Método | Ruta |
|---|---|
| `GET` `POST` | `/usuarios` |
| `GET` `PATCH` `DELETE` | `/usuarios/:id` |
| `GET` `POST` | `/roles` |
| `GET` `PATCH` `DELETE` | `/roles/:id` |
| `GET` | `/roles/:id/usuarios/cantidad` |
| `PUT` | `/roles/:id/permisos` |
| `GET` | `/modulos` (solo sesión) |
| `GET` | `/usuarios/directorio`, `/roles/directorio` |

El directorio de usuarios trae cada usuario con su rol, si administra y el
resumen de la pantalla; el de roles, cuántos usuarios y módulos tiene cada uno.

**Siempre queda un administrador** (usuario activo cuyo rol puede ver y editar
«Usuarios y roles»): guardar permisos, cambiar el rol de un usuario,
desactivarlo o eliminarlo responden 409 si dejarían al sistema sin ninguno.
Un rol con usuarios no se puede eliminar (409) ni repetir nombre (400).

### Catálogos

`/clientes`, `/proveedores` y `/productos`, cada uno con `GET` y `POST` en la
raíz y `GET`, `PATCH` y `DELETE` en `/:id`. Crear, editar y eliminar piden esa
acción en el módulo del catálogo (Clientes, Proveedores o Productos). Leer pide
«ver» en el módulo o en alguna pantalla que use la lista:

| Catálogo | Lo leen, además de su módulo |
| --- | --- |
| Productos | Pago a proveedor, Control de aceite, Control de carga, Cotizaciones, Cuadre |
| Clientes | Control de carga, Cobro a clientes, Cotizaciones |
| Proveedores | Pago a proveedor, Control de aceite, Cuadre |

`GET /{catálogo}/directorio` es para la pantalla del catálogo (pide «ver» en su
módulo): los mismos registros con su `uso` (cuántas ventas, compras y
cotizaciones tienen y `ultimaActividad`), un `resumen` (`total`,
`sinMovimientos`) y `conSaldo`. Los productos traen además su `existencia`
disponible y el resumen `conExistencia`. El `saldo` de cada registro y
`resumen.conSaldo` / `resumen.saldoTotal` solo llegan con `conSaldo: true`: a
quien tiene «ver» en Cobro a clientes (clientes) o en Pago a proveedor
(proveedores). Los saldos usan las mismas reglas que Cobros y Compras.

`DELETE` de un registro con movimientos responde `409` diciendo cuáles: «No se
puede eliminar «Ana»: tiene 3 ventas y 1 cotización.».

Los productos llevan `unidad` (`gal` o `caja`; fija una vez que el producto
tiene compras o cotizaciones) y `categoriaId` (se puede cambiar siempre); al
leerlos traen `categoria: { id, nombre, clave }`.

`/categorias`: `GET` con los mismos lectores que Productos; `POST` (crear en Productos), `PATCH /:id`
(renombrar; editar en Productos) y `DELETE /:id` (eliminar en Productos).
Combustible y Aceite son del sistema (`clave` fija): se pueden renombrar pero no
borrar. Las demás se borran solo si ningún producto las usa. El nombre no se
repite sin distinguir mayúsculas ni acentos. Solo los productos en galones de
la categoría Combustible suman en las cifras de galones; el filtro
`categoria` de compras y lotes recibe la clave (`combustible` o `aceite`).

### Compras

| Método | Ruta |
|---|---|
| `GET` `POST` | `/compras` (filtros: `desde`, `hasta`, `proveedorId`, `productoId`, `categoria`, `estadoPago`, `busqueda`, `limite`) |
| `GET` | `/compras/resumen` · `/compras/movimientos` (mismos filtros, sin tope) |
| `GET` `DELETE` | `/compras/:id` |
| `GET` | `/compras/:id/pagos` |
| `GET` | `/lotes` (filtros: `desde`, `hasta`, `proveedorId`, `productoId`, `categoria`, `soloDisponibles`, `limite`) |
| `GET` | `/lotes/:id` |
| `POST` | `/pagos-proveedor` |
| `DELETE` | `/pagos-proveedor/:id` |

La existencia de los lotes solo cambia al registrar o anular una venta
(`POST` y `DELETE` en `/ventas`), siempre en la misma transacción.

### Ventas

| Método | Ruta |
|---|---|
| `GET` `POST` | `/ventas` (filtros: `desde`, `hasta`, `clienteId`, `loteCompraId`, `soloConSaldo`, `limite`) |
| `POST` | `/ventas/por-lotes` |
| `GET` `DELETE` | `/ventas/:id` |
| `GET` | `/ventas/:id/pagos` |
| `POST` | `/pagos-cliente` · `/pagos-cliente/consulta-rango` |
| `DELETE` | `/pagos-cliente/:id` |

### Cotizaciones

| Método | Ruta |
|---|---|
| `GET` `POST` | `/cotizaciones` (filtros: `desde`, `hasta`, `clienteId`) |
| `GET` `PUT` `DELETE` | `/cotizaciones/:id` |
| `PATCH` | `/cotizaciones/:id/estado` |
| `POST` | `/cotizaciones/:id/convertir` · `/cotizaciones/:id/anular-conversion` |

Convertir y anular la conversión son una sola transacción cada una: crean o
anulan todas las ventas de la cotización, mueven la existencia de sus lotes y
ajustan los enlaces y el estado. Una cotización convertida no se puede editar,
cambiar de estado ni borrar hasta anular su conversión.

Las lecturas devuelven las filas en snake_case y con sus relaciones anidadas
(por ejemplo, una venta trae su cliente y su lote). El frontend las convierte a
sus entidades.

### Errores

Todas las respuestas de error tienen la misma forma:

```json
{ "error": { "codigo": "VALIDACION", "mensaje": "Revisa los datos.", "campos": { "correo": "..." } } }
```

| Código HTTP | `codigo` | Cuándo |
|---|---|---|
| 400 | `VALIDACION` | Datos incompletos o con formato incorrecto |
| 401 | `AUTENTICACION` | Sin token, token vencido o credenciales incorrectas |
| 403 | `PERMISO_DENEGADO` | El rol no tiene el permiso, o el origen no está en CORS |
| 404 | `NO_ENCONTRADO` | El registro no existe |
| 409 | `CONFLICTO` | Choca con otro registro (duplicado, o tiene registros que dependen de él) |
| 429 | `CONFLICTO` | Límite de inicios de sesión (trae la cabecera `Retry-After`) |
| 502 | `INFRAESTRUCTURA` | La base de datos falló o no respondió |

---

## Servidor

Ya no corre en Docker: en el servidor se compila y se ejecuta directo con
Node.

```bash
npm install
npm run build        # compila a dist/
npm start            # node dist/index.js
```

Requiere el `.env` con las variables de arriba (`DB_SERVIDOR`, `DB_CLAVE`,
`JWT_SECRETO`...) y que `NODE_ENV=production`. Cómo mantenerlo corriendo entre
reinicios (un gestor de procesos, un servicio de systemd, etc.) queda a
criterio de quien administre el servidor.

### Servir también el frontend

Antes lo hacía nginx, dentro del contenedor que armaba `compose.yaml`. Ahora,
si se configura `FRONTEND_DIST` con la carpeta del build
(`SIC-InvLaFe-frontend/apps/web/dist`), este mismo backend sirve esos archivos
y la API desde el mismo puerto — no hace falta ningún servidor web delante:

```bash
# Antes de arrancar el backend, compilar el frontend:
cd ../SIC-InvLaFe-frontend && npm run build

# En el .env del backend:
FRONTEND_DIST=../SIC-InvLaFe-frontend/apps/web/dist
```

Sirve los archivos estáticos (JS, CSS, imágenes) y, para cualquier otra ruta
que no empiece por `/api` ni sea un archivo, responde `index.html` — así el
router del frontend puede resolver una ruta como `/ventas` al recargar la
página, en vez de que el servidor responda 404 porque no existe ese archivo.
Las rutas `/api/...` que no existen siguen devolviendo el 404 en JSON de
siempre; nunca las intercepta este mecanismo.

Si no se configura `FRONTEND_DIST`, el backend se comporta exactamente igual
que antes: solo responde `/api/...`, y el frontend lo sirve otra cosa (el
propio Vite en desarrollo, o lo que se decida en el servidor).
