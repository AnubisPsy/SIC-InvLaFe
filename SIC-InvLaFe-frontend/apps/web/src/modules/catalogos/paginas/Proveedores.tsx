import { MODULOS } from "@invlafe/core";
import {
  useActualizarProveedor,
  useCrearProveedor,
  useEliminarProveedor,
  useDirectorioProveedores,
} from "@invlafe/query";
import { Truck } from "lucide-react";
import { EncabezadoPagina } from "../../../shared/ui";
import { PanelContactos } from "../componentes/PanelContactos";

export function Proveedores() {
  return (
    <>
      <EncabezadoPagina
        titulo="Proveedores"
        descripcion="Directorio de proveedores. Son los que aparecen al registrar una compra o un abono."
      />

      <PanelContactos
        modulo={MODULOS.PROVEEDORES}
        singular="proveedor"
        plural="proveedores"
        icono={Truck}
        moduloSaldo={MODULOS.PAGO_PROVEEDOR}
        etiquetaSaldo="Por pagar"
        usarDirectorio={useDirectorioProveedores}
        usarCrear={useCrearProveedor}
        usarActualizar={useActualizarProveedor}
        usarEliminar={useEliminarProveedor}
      />
    </>
  );
}
