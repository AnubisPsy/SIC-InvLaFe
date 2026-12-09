# SIC — Inversiones La Fe

Sistema de inventario y control de combustible: compras por lote, despacho a
clientes, cobros, cuadre de galones y administración de usuarios.

| Carpeta | Qué es | README |
|---|---|---|
| [`SIC-InvLaFe-frontend/`](SIC-InvLaFe-frontend) | Monorepo de npm (core, query, app web) con la lógica de negocio y la interfaz | [frontend/README.md](SIC-InvLaFe-frontend/README.md) |
| [`SIC-InvLaFe-backend/`](SIC-InvLaFe-backend) | API con el inicio de sesión y todo el acceso a SQL Server | [backend/README.md](SIC-InvLaFe-backend/README.md) |

```
Navegador ──► frontend (Vite/estático) ──► /api ──► backend (Node) ──► SQL Server
```

El navegador nunca habla con la base: le pide todo al backend, que exige una
sesión válida en cada petición.

---

## Desarrollo

```bash
# Backend
cd SIC-InvLaFe-backend
npm install
cp .env.example .env          # DB_SERVIDOR, DB_USUARIO, DB_CLAVE, JWT_SECRETO, CORS_ORIGENES
npm run dev                   # http://localhost:3000

# Frontend, en otra terminal
cd SIC-InvLaFe-frontend
npm install
cp apps/web/.env.example apps/web/.env   # VITE_API_URL=http://localhost:3000
npm run dev                              # http://localhost:5173
```

---

## Servidor

Ya no se despliega con Docker (ni `compose.yaml` ni los `Dockerfile` de
cada proyecto, que se quitaron junto con PostgreSQL). El backend corre
directo con Node contra SQL Server — ver la sección «Servidor» del
[README del backend](SIC-InvLaFe-backend/README.md) para `npm run build` +
`npm start`, las variables de entorno y cómo crear o recuperar el primer
administrador.

Cómo servir el frontend ya compilado en producción (antes lo hacía nginx
dentro del contenedor que armaba `compose.yaml`) está pendiente de
decidir: por ahora, `npm run build` dentro de `SIC-InvLaFe-frontend` deja
los archivos listos en `apps/web/dist`, pero falta elegir con qué se
sirven en el servidor nuevo.
