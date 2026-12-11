import { esErrorApp, textoDeError } from "@invlafe/core";
import { CircularProgress, ListItemIcon, Menu, MenuItem } from "@mui/material";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { useState } from "react";
import { Boton, useAvisos } from "../ui";

/**
 * Botón "Exportar" con un menú de dos formatos, PDF y Excel.
 */
export function MenuExportar({
  deshabilitado = false,
  alElegirPdf,
  alElegirExcel,
}: {
  deshabilitado?: boolean;
  alElegirPdf: () => void | Promise<void>;
  alElegirExcel: () => void | Promise<void>;
}) {
  const [anclaje, setAnclaje] = useState<HTMLElement | null>(null);
  const [procesando, setProcesando] = useState(false);
  const avisos = useAvisos();

  async function elegir(accion: () => void | Promise<void>) {
    setAnclaje(null);
    setProcesando(true);
    try {
      await accion();
    } catch (error) {
      // Si falló la consulta del reporte, el core ya dice qué pasó y qué hacer.
      // Si no, lo más probable: sin conexión al descargar el generador (se
      // carga al exportar, no con la página).
      avisos.error(
        esErrorApp(error)
          ? textoDeError(error)
          : "No se pudo exportar el archivo. Revisa tu conexión e intenta de nuevo.",
      );
    } finally {
      setProcesando(false);
    }
  }

  const bloqueado = deshabilitado || procesando;

  return (
    <>
      <Boton
        variante="contorno"
        disabled={bloqueado}
        aria-haspopup="menu"
        aria-expanded={Boolean(anclaje)}
        onClick={(evento) => setAnclaje(evento.currentTarget)}
        iconoInicio={procesando ? <CircularProgress size={16} aria-hidden /> : <Download size={16} aria-hidden />}
        iconoFin={
          <ChevronDown
            size={16}
            style={{ transition: "transform 150ms", transform: anclaje ? "rotate(180deg)" : undefined }}
            aria-hidden
          />
        }
      >
        {procesando ? "Exportando…" : "Exportar"}
      </Boton>

      <Menu
        anchorEl={anclaje}
        open={Boolean(anclaje)}
        onClose={() => setAnclaje(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 168 } } }}
      >
        <MenuItem onClick={() => elegir(alElegirPdf)}>
          <ListItemIcon>
            <FileText size={16} aria-hidden />
          </ListItemIcon>
          PDF
        </MenuItem>
        <MenuItem onClick={() => elegir(alElegirExcel)}>
          <ListItemIcon>
            <FileSpreadsheet size={16} aria-hidden />
          </ListItemIcon>
          Excel
        </MenuItem>
      </Menu>
    </>
  );
}
