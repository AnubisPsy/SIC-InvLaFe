import { Router } from "express";
import { parametroDeRuta } from "../../compartido/http.js";
import { exigirAutenticacion } from "../../middleware/autenticacion.js";
import { exigirAlgunPermiso, exigirPermiso } from "../../middleware/autorizacion.js";
import { MODULOS, type ClaveModulo } from "../acceso/modulos.js";
import {
  CLIENTES,
  PRODUCTOS,
  PROVEEDORES,
  actualizar,
  crear,
  eliminar,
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
 * Crea las 5 rutas de un catálogo, con sesión y permiso.
 *
 * - GET    /       → { registros: [...] }        ver en alguno de `lectores`
 * - GET    /:id    → { registro: {...} | null }  ver en alguno de `lectores`
 * - POST   /       → { registro: {...} }         crear en `modulo`
 * - PATCH  /:id    → { registro: {...} }         editar en `modulo`
 * - DELETE /:id    → 204 sin cuerpo              eliminar en `modulo`
 */
function rutasDeCatalogo(
  def: DefinicionCatalogo,
  modulo: ClaveModulo,
  lectores: readonly ClaveModulo[],
): Router {
  const rutas = Router();
  rutas.use(exigirAutenticacion);
  const leer = exigirAlgunPermiso(lectores, "ver");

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
    await eliminar(def, parametroDeRuta(req, "id"));
    res.status(204).end();
  });

  return rutas;
}

export const rutasClientes = rutasDeCatalogo(CLIENTES, MODULOS.CLIENTES, LECTORES_CLIENTES);
export const rutasProveedores = rutasDeCatalogo(PROVEEDORES, MODULOS.PROVEEDORES, LECTORES_PROVEEDORES);
export const rutasProductos = rutasDeCatalogo(PRODUCTOS, MODULOS.PRODUCTOS, LECTORES_PRODUCTOS);
