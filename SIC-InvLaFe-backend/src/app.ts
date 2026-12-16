import cors from "cors";
import express, { type Express } from "express";
import path from "node:path";
import { ErrorPermisoDenegado } from "./compartido/errores.js";
import { leerEntorno } from "./config/entorno.js";
import { baseDisponible } from "./infraestructura/db/pool.js";
import { manejarErrores, rutaNoEncontrada } from "./middleware/errores.js";
import { rutasAcceso } from "./modulos/acceso/rutas.js";
import { rutasClientes, rutasProductos, rutasProveedores } from "./modulos/catalogos/rutas.js";
import { rutasCategorias } from "./modulos/categorias/rutas.js";
import { rutasCompras, rutasLotes, rutasPagosProveedor } from "./modulos/compras/rutas.js";
import { rutasCotizaciones } from "./modulos/cotizaciones/rutas.js";
import { rutasCuadre } from "./modulos/inventario/rutas.js";
import { rutasPendientes } from "./modulos/pendientes/rutas.js";
import { rutasModulos, rutasRoles } from "./modulos/roles/rutas.js";
import { rutasUsuarios } from "./modulos/usuarios/rutas.js";
import { rutasPagosCliente, rutasVentas } from "./modulos/ventas/rutas.js";

/**
 * Construcción de la aplicación, separada del arranque del servidor para poder
 * montarla en pruebas sin ocupar un puerto.
 */
export function crearApp(): Express {
  const entorno = leerEntorno();
  const app = express();

  // Cloudflare Tunnel (cloudflared, en este mismo servidor) entrega las
  // peticiones de https://invlafe.forerunnerio.dev en localhost, así que sin
  // esto todos los clientes llegarían como 127.0.0.1 y compartirían el límite
  // de intentos de login.
  //
  // Cloudflare añade al final de `X-Forwarded-For` la IP de quien se conectó,
  // y Express toma la última que no sea de confianza: un valor inventado por
  // el cliente queda delante y se ignora. `X-Forwarded-Proto` (https) hace
  // falta para que `req.protocol` cuadre con el origen en la regla de CORS
  // de mismo origen de más abajo.
  //
  // "loopback" confía en `X-Forwarded-For` y `X-Forwarded-Proto` solo cuando
  // la conexión viene de 127.0.0.1 o ::1, es decir, del proxy local. Quien
  // entre directo por la red local o la IP de Tailscale no puede falsear su IP
  // con esos encabezados: se usa la de su conexión. Con `1` se confiaría en el
  // encabezado de cualquier conexión, y bastaría inventar una IP distinta en
  // cada intento para saltarse el límite.
  app.set("trust proxy", "loopback");
  app.disable("x-powered-by");

  /**
   * CORS restringido a los orígenes declarados en `CORS_ORIGENES`.
   *
   * Siempre se aceptan:
   * - Las peticiones sin `Origin` (curl, health checks, otro servidor): CORS es
   *   una protección del navegador contra sitios de terceros, no un control de
   *   acceso. Quien protege la API es el token.
   * - Las del mismo origen: si este backend sirve también el frontend
   *   (`FRONTEND_DIST`), la página y la API comparten dirección. Sin esta
   *   regla habría que listar cada forma de abrir la app (IP, nombre, puerto).
   */
  app.use(
    cors((req, callback) => {
      const origen = req.headers.origin;
      const mismoOrigen = origen === `${req.protocol}://${req.get("host")}`;

      if (!origen || mismoOrigen || entorno.origenesPermitidos.includes(origen)) {
        callback(null, {
          origin: true,
          methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
          allowedHeaders: ["Content-Type", "Authorization"],
          maxAge: 86400,
        });
        return;
      }
      // Un `ErrorHttp` en vez de un `Error` pelado: así el rechazo sale como
      // 403 con cuerpo JSON y no como un 500 que parecería un fallo nuestro.
      callback(
        new ErrorPermisoDenegado(undefined, `origen ${origen} fuera de CORS_ORIGENES`),
      );
    }),
  );

  // Las contraseñas y los nombres caben de sobra en 100 KB; un límite bajo
  // evita que una petición enorme ocupe memoria del servidor.
  app.use(express.json({ limit: "100kb" }));

  /**
   * Sonda de salud, sin autenticación: el frontend la usa para distinguir
   * «el backend está caído» de «el backend rechazó la operación», y es lo que
   * consultan los servicios de hosting para saber si el proceso vive.
   */
  app.get("/api/salud", async (_req, res) => {
    const baseDatos = (await baseDisponible()) ? "ok" : "sin conexion";
    res
      .status(baseDatos === "ok" ? 200 : 503)
      .json({ estado: "ok", servicio: "sic-invlafe-backend", baseDatos });
  });

  // Sin autenticación: es donde se obtiene la sesión. Ver `rutasAcceso`.
  app.use("/api/acceso", rutasAcceso);
  app.use("/api/usuarios", rutasUsuarios);
  app.use("/api/roles", rutasRoles);
  app.use("/api/modulos", rutasModulos);
  app.use("/api/clientes", rutasClientes);
  app.use("/api/proveedores", rutasProveedores);
  app.use("/api/productos", rutasProductos);
  app.use("/api/categorias", rutasCategorias);
  app.use("/api/compras", rutasCompras);
  app.use("/api/lotes", rutasLotes);
  app.use("/api/pagos-proveedor", rutasPagosProveedor);
  app.use("/api/ventas", rutasVentas);
  app.use("/api/pagos-cliente", rutasPagosCliente);
  app.use("/api/cotizaciones", rutasCotizaciones);
  app.use("/api/cuadre", rutasCuadre);
  app.use("/api/pendientes", rutasPendientes);

  /**
   * El frontend ya compilado (`apps/web/dist`), si `FRONTEND_DIST` está
   * configurado: esto reemplaza al nginx que lo servía en Docker.
   *
   * Dos partes: los archivos estáticos (JS, CSS, imágenes) y, para
   * cualquier otra ruta que no sea de archivo ni de `/api`, `index.html` —
   * así el router del frontend (`react-router`) puede resolver rutas como
   * `/ventas` al recargar la página, que de otro modo serían un 404 porque
   * el servidor no tiene ese archivo.
   *
   * Nunca intercepta `/api` ni `/api/...`: lo que no encuentre ahí sigue de largo
   * hasta `rutaNoEncontrada`, que responde el mismo 404 en JSON de siempre.
   */
  if (entorno.frontendDist) {
    const distDir = entorno.frontendDist;

    // Vite pone en `assets/` los archivos con un hash en el nombre: su
    // contenido nunca cambia, así que el navegador puede guardarlos un año sin
    // volver a preguntar. `index.html` es lo contrario: siempre se revalida,
    // para que tras un despliegue se cargue el que apunta a los assets nuevos.
    app.use(
      "/assets",
      express.static(path.join(distDir, "assets"), {
        immutable: true,
        maxAge: "1y",
      }),
    );
    app.use(express.static(distDir, { index: false }));
    app.use((req, res, next) => {
      const esApi = req.path === "/api" || req.path.startsWith("/api/");
      if ((req.method !== "GET" && req.method !== "HEAD") || esApi) {
        next();
        return;
      }
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.use(rutaNoEncontrada);
  app.use(manejarErrores);

  return app;
}
