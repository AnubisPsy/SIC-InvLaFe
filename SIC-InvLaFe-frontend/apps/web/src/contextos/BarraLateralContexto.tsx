import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface ValorBarraLateral {
  /** Expandida (con texto) frente a riel de iconos. Solo cuenta en escritorio. */
  expandida: boolean;
  /** El cursor está sobre el riel: se abre por encima sin mover el contenido. */
  sobrevolada: boolean;
  alternar: () => void;
  setSobrevolada: (valor: boolean) => void;
}

const ContextoBarraLateral = createContext<ValorBarraLateral | null>(null);

// Igual que el punto `lg` del tema: así el contexto y los estilos cambian a la
// vez. Por debajo, en tableta, la barra es siempre un riel de iconos; en el
// teléfono no existe y la sustituye la barra inferior.
const ESCRITORIO = 1200;
const CLAVE_PREFERENCIA = "invlafe:menu-expandido";

function leerPreferencia(): boolean {
  try {
    return globalThis.localStorage.getItem(CLAVE_PREFERENCIA) !== "no";
  } catch {
    return true;
  }
}

export function ProveedorBarraLateral({ children }: { children: ReactNode }) {
  const [expandida, setExpandida] = useState(leerPreferencia);
  const [sobrevolada, setSobrevolada] = useState(false);
  const [esEscritorio, setEsEscritorio] = useState(
    () => globalThis.innerWidth >= ESCRITORIO,
  );

  useEffect(() => {
    const consulta = globalThis.matchMedia(`(min-width: ${ESCRITORIO}px)`);
    const alCambiar = (evento: MediaQueryListEvent | MediaQueryList) =>
      setEsEscritorio(evento.matches);

    alCambiar(consulta);
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, []);

  const alternar = useCallback(() => {
    setExpandida((valor) => {
      try {
        globalThis.localStorage.setItem(CLAVE_PREFERENCIA, valor ? "no" : "si");
      } catch {
        // Sin almacenamiento (modo privado estricto) la preferencia dura la sesión.
      }
      return !valor;
    });
  }, []);

  return (
    <ContextoBarraLateral
      value={{
        // En tableta el riel no se expande: el contenido no tiene ancho que ceder.
        expandida: esEscritorio ? expandida : false,
        sobrevolada,
        alternar,
        setSobrevolada,
      }}
    >
      {children}
    </ContextoBarraLateral>
  );
}

export function useBarraLateral(): ValorBarraLateral {
  const valor = useContext(ContextoBarraLateral);
  if (!valor) {
    throw new Error(
      "useBarraLateral debe usarse dentro de <ProveedorBarraLateral>.",
    );
  }
  return valor;
}
