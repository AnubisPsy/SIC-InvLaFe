import { CLAVE_ACEITE, MODULOS } from "@invlafe/core";
import { useCategorias, useProductos } from "@invlafe/query";
import { Box } from "@mui/material";
import { Alerta, Cargador } from "../../../shared/ui";
import { PantallaCompras } from "../../compras/componentes/PantallaCompras";

/**
 * Mismo flujo que "Pago a proveedor", restringido a los productos de
 * categoría aceite. El backend filtra por la categoría; la pantalla solo
 * mira el catálogo para avisar si no hay ninguno y para fijar el producto al
 * registrar una compra cuando hay uno solo.
 */
export function ControlAceite() {
  const productos = useProductos();
  // Solo para el aviso: la categoría se puede renombrar, y se nombra como está.
  const categorias = useCategorias();
  const nombreAceite = categorias.data?.find((categoria) => categoria.clave === CLAVE_ACEITE)?.nombre ?? "Aceite";

  const aceites = (productos.data ?? []).filter((producto) => producto.categoria.clave === CLAVE_ACEITE);

  if (productos.isPending) return <Cargador etiqueta="Cargando el catálogo…" />;

  if (aceites.length === 0) {
    return (
      <Box sx={{ mx: "auto", maxWidth: 576, py: 5 }}>
        <Alerta tipo="advertencia" titulo="No hay productos de aceite">
          Ningún producto tiene la categoría {nombreAceite}. Asígnala en Catálogos → Productos para
          usar este módulo.
        </Alerta>
      </Box>
    );
  }

  // Con un solo producto de aceite, la compra nueva lo trae elegido; con varios
  // se elige en cada línea (fijar el primero obligaría a comprar ese).
  const unico = aceites.length === 1 ? aceites[0] : null;

  return (
    <PantallaCompras
      modulo={MODULOS.CONTROL_ACEITE}
      titulo="Control de aceite"
      descripcion="Compras, saldos y abonos de las facturas que traen productos de aceite."
      categoria={CLAVE_ACEITE}
      productoFijo={unico?.id ?? null}
      nombreProducto={unico?.nombre}
    />
  );
}
