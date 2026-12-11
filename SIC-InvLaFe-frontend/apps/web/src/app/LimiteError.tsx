import { Box, Typography } from "@mui/material";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { neutro, petroleo } from "../config/tema";

interface Estado {
  error: Error | null;
}

/**
 * Límite de error de la aplicación.
 *
 * Existe sobre todo por el arranque: si faltan las variables de entorno, el
 * contenedor lanza durante el primer render y sin esto el usuario
 * solo vería una página en blanco. Aquí al menos lee qué configurar.
 */
export class LimiteError extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { error: null };

  static getDerivedStateFromError(error: Error): Estado {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error no controlado en la aplicación:", error, info);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    // La guía de configuración es para quien instala el sistema: solo en
    // desarrollo. A la persona que lo usa nunca se le muestra el texto de la
    // excepción.
    const esConfiguracion = import.meta.env.DEV && error.message.includes("variable de entorno");

    /*
      Sin `sx` con tokens de tema: este límite de error puede renderizar antes
      de que `ProveedorTema` llegue a montarse (está por debajo en el árbol,
      dentro de `Proveedores`), así que los colores van fijos, tal como en el
      original sin variante oscura.
    */
    return (
      <Box
        sx={{
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: neutro[50],
          p: 3,
        }}
      >
        <Box
          sx={{
            width: "100%",
            maxWidth: 512,
            borderRadius: "10px",
            border: `1px solid ${neutro[200]}`,
            bgcolor: "#ffffff",
            p: 3,
            boxShadow: "0 1px 2px rgba(12, 18, 21, 0.06), 0 8px 24px -6px rgba(12, 18, 21, 0.14)",
          }}
        >
          <Typography variant="h1" sx={{ fontSize: 18, fontWeight: 600, color: neutro[900] }}>
            {esConfiguracion
              ? "Falta configurar la conexión"
              : "Algo salió mal"}
          </Typography>

          <Typography sx={{ mt: 1, whiteSpace: "pre-wrap", fontSize: 14, color: neutro[600] }}>
            {esConfiguracion
              ? error.message
              : "No pudimos mostrar esta pantalla. Recarga la página e inténtalo de nuevo. Si sigue pasando, avisa al administrador."}
          </Typography>

          {esConfiguracion && (
            <Box
              component="pre"
              sx={{
                mt: 2,
                overflowX: "auto",
                borderRadius: 2,
                bgcolor: neutro[100],
                p: 2,
                fontSize: 12,
                color: neutro[700],
              }}
            >
{`# apps/web/.env
VITE_API_URL=http://localhost:3000`}
            </Box>
          )}

          <Box
            component="button"
            type="button"
            onClick={() => globalThis.location.reload()}
            sx={{
              mt: 3,
              borderRadius: "6px",
              border: 0,
              bgcolor: petroleo[600],
              px: 2.5,
              py: 1.5,
              fontSize: 14,
              fontWeight: 500,
              color: "#ffffff",
              cursor: "pointer",
              transition: "background-color 150ms",
              "&:hover": { bgcolor: petroleo[700] },
              "&:focus-visible": { outline: `2px solid ${petroleo[600]}`, outlineOffset: 2 },
            }}
          >
            Recargar
          </Box>
        </Box>
      </Box>
    );
  }
}
