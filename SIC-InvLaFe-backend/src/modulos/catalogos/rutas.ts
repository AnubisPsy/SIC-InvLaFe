import { Router, type Request } from "express";
import { parametroDeRuta } from "../../compartido/http.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirAlgunPermiso, exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS, type ClaveModulo } from "../acceso/modulos.js";
import { accionesPermitidas } from "../acceso/servicio.js";
import {
  directorioClientes,
  directorioProductos,
  directorioProveedores,
  eliminarSiLibre,
  type Directorio,
} from "./directorio.js";
import {
  CLIENTES,
  PRODUCTOS,
  PROVEEDORES,
  actualizar,
  crear,
  listar,
  obtener,
  validarDatos,
  type DefinicionCatalogo,
} from "./servicio.js";

/**
 * Quién puede leer cada catálogo: su propia pantalla y las que lo usan en sus
 * formularios y filtros. Escribir pide el permiso de la pantalla del catálogo.
 * Leer pide «ver» en cualquiera de ellas (las demás acciones ya exigen «ver»).
 *
 * - Productos: Compras y Control de aceite (nueva compra), Despachos,
 *   Cotizaciones y Cuadre (filtros).
 * - Clientes: Despachos (nueva venta), Cobros y Cotizaciones.
 * - Proveedores: Compras y Control de aceite (nueva compra) y Cuadre (filtros).
 *
 * Si una pantalla empieza a usar un catálogo, hay que añadirla aquí o
 * recibirá un 403.
 */
export const LECTORES_PRODUCTOS: readonly ClaveModulo[] = [
  MODULOS.PRODUCTOS,
  MODULOS.PAGO_PROVEEDOR,
  MODULOS.CONTROL_ACEITE,
  MODULOS.CONTROL_CARGA,
  MODULOS.COTIZACIONES,
  MODULOS.CUADRE_GALONES,
];
const LECTORES_CLIENTES: readonly ClaveModulo[] = [
  MODULOS.CLIENTES,
  MODULOS.CONTROL_CARGA,
  MODULOS.COBRO_CLIENTES,
  MODULOS.COTIZACIONES,
];
const LECTORES_PROVEEDORES: readonly ClaveModulo[] = [
  MODULOS.PROVEEDORES,
  MODULOS.PAGO_PROVEEDOR,
  MODULOS.CONTROL_ACEITE,
  MODULOS.CUADRE_GALONES,
];

/**
 * Si el solicitante ve el dinero de `modulo` (Cobros para los saldos de
 * clientes, Pago a proveedor para los de proveedores).
 */
async function veSaldos(req: Request, modulo: ClaveModulo): Promise<boolean> {
  return (await accionesPermitidas(req.solicitante?.usuario.rolId ?? null, modulo)).ver;
}

/**
 * Crea las rutas de un catálogo, con sesión y permiso.
 *
 * - GET    /directorio → { registros, resumen, conSaldo }  ver en `modulo` (su pantalla)
 * - GET    /       → { registros: [...] }        ver en alguno de `lectores`
 * - GET    /:id    → { registro: {...} | null }  ver en alguno de `lectores`
 * - POST   /       → { registro: {...} }         crear en `modulo`
 * - PATCH  /:id    → { registro: {...} }         editar en `modulo`
 * - DELETE /:id    → 204 sin cuerpo              eliminar en `modulo`; 409 diciendo
 *                                                 qué movimientos lo usan
 */
function rutasDeCatalogo(
  def: DefinicionCatalogo,
  modulo: ClaveModulo,
  lectores: readonly ClaveModulo[],
  directorio: (req: Request) => Promise<Directorio<unknown>>,
): Router {
  const rutas = Router();
  rutas.use(exigirAutenticacion);
  const leer = exigirAlgunPermiso(lectores, "ver");

  // Antes de `/:id`, que si no lo tomaría como un id.
  rutas.get("/directorio", exigirPermiso(modulo, "ver"), async (req, res) => {
    res.status(200).json(await directorio(req));
  });

  rutas.get("/", leer, async (_req, res) => {
    res.status(200).json({ registros: await listar(def) });
  });

  rutas.get("/:id", leer, async (req, res) => {
    res.status(200).json({ registro: await obtener(def, parametroDeRuta(req, "id")) });
  });

  rutas.post("/", exigirPermiso(modulo, "crear"), async (req, res) => {
    res.status(201).json({ registro: await crear(def, validarDatos(def, req.body)) });
  });

  rutas.patch("/:id", exigirPermiso(modulo, "editar"), async (req, res) => {
    const registro = await actualizar(def, parametroDeRuta(req, "id"), validarDatos(def, req.body));
    res.status(200).json({ registro });
  });

  rutas.delete("/:id", exigirPermiso(modulo, "eliminar"), async (req, res) => {
    await eliminarSiLibre(def, parametroDeRuta(req, "id"));
    res.status(204).end();
  });

  return rutas;
}

export const rutasClientes = rutasDeCatalogo(CLIENTES, MODULOS.CLIENTES, LECTORES_CLIENTES, async (req) =>
  directorioClientes(await veSaldos(req, MODULOS.COBRO_CLIENTES)),
);
export const rutasProveedores = rutasDeCatalogo(PROVEEDORES, MODULOS.PROVEEDORES, LECTORES_PROVEEDORES, async (req) =>
  directorioProveedores(await veSaldos(req, MODULOS.PAGO_PROVEEDOR)),
);
export const rutasProductos = rutasDeCatalogo(PRODUCTOS, MODULOS.PRODUCTOS, LECTORES_PRODUCTOS, () => directorioProductos());
