/* =============================================================================
   SIC-InvLaFe: esquema para SQL Server 2025
   Traducido del esquema de PostgreSQL (db/esquema.sql). Sin datos.

   Equivalencias usadas:
     uuid, bigint identity           -> INT IDENTITY(1,1) (IDs 1, 2, 3...)
     text                            -> NVARCHAR(n) (o NVARCHAR(MAX) para textos libres)
     boolean                         -> BIT
     numeric / numeric(14,2)         -> DECIMAL(18,4) / DECIMAL(14,2)
     timestamp with time zone, now() -> DATETIMEOFFSET(3) DEFAULT SYSDATETIMEOFFSET()
     índice único lower(usuario)     -> índice único filtrado (la intercalación ya
                                        ignora mayúsculas y minúsculas)

   Recrea la base sic_invlafe desde cero (borra la anterior si existe).
   ============================================================================= */

USE master;
GO
IF DB_ID(N'sic_invlafe') IS NOT NULL
BEGIN
    ALTER DATABASE sic_invlafe SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE sic_invlafe;
END
GO
CREATE DATABASE sic_invlafe;
GO
USE sic_invlafe;
GO

/* ---------- Catálogos y acceso ---------- */

CREATE TABLE dbo.roles (
    id        INT IDENTITY(1,1) NOT NULL CONSTRAINT roles_pkey PRIMARY KEY,
    nombre    NVARCHAR(100)    NOT NULL CONSTRAINT roles_nombre_key UNIQUE,
    creado_en DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.modulos (
    id     INT IDENTITY(1,1) NOT NULL CONSTRAINT modulos_pkey PRIMARY KEY,
    nombre NVARCHAR(100)    NOT NULL CONSTRAINT modulos_nombre_key UNIQUE
);

CREATE TABLE dbo.permisos_rol (
    id             INT IDENTITY(1,1) NOT NULL CONSTRAINT permisos_rol_pkey PRIMARY KEY,
    rol_id         INT NOT NULL,
    modulo_id      INT NOT NULL,
    puede_ver      BIT NOT NULL DEFAULT 0,
    puede_crear    BIT NOT NULL DEFAULT 0,
    puede_editar   BIT NOT NULL DEFAULT 0,
    puede_eliminar BIT NOT NULL DEFAULT 0,
    CONSTRAINT permisos_rol_rol_id_modulo_id_key UNIQUE (rol_id, modulo_id),
    CONSTRAINT permisos_rol_rol_id_fkey    FOREIGN KEY (rol_id)    REFERENCES dbo.roles(id)   ON DELETE CASCADE,
    CONSTRAINT permisos_rol_modulo_id_fkey FOREIGN KEY (modulo_id) REFERENCES dbo.modulos(id) ON DELETE CASCADE
);

CREATE TABLE dbo.usuarios (
    id                      INT IDENTITY(1,1) NOT NULL CONSTRAINT usuarios_pkey PRIMARY KEY,
    nombre                  NVARCHAR(200) NOT NULL,
    correo                  NVARCHAR(254) NOT NULL,
    telefono                NVARCHAR(50)  NULL,
    rol_id                  INT NULL,
    activo                  BIT NOT NULL DEFAULT 1,
    creado_en               DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    usuario                 NVARCHAR(30)  NULL,
    debe_cambiar_contrasena BIT NOT NULL DEFAULT 0,
    contrasena_hash         NVARCHAR(100) NULL,
    -- Equivale a la expresión regular ^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$
    CONSTRAINT usuarios_usuario_formato CHECK (
        usuario IS NULL OR (
            LEN(usuario) BETWEEN 3 AND 30
            AND usuario LIKE '[A-Za-z0-9]%'
            AND usuario NOT LIKE '%[^A-Za-z0-9._-]%'
        )
    ),
    CONSTRAINT usuarios_rol_id_fkey FOREIGN KEY (rol_id) REFERENCES dbo.roles(id)
);

CREATE UNIQUE INDEX usuarios_usuario_unico ON dbo.usuarios (usuario) WHERE usuario IS NOT NULL;

CREATE TABLE dbo.clientes (
    id        INT IDENTITY(1,1) NOT NULL CONSTRAINT clientes_pkey PRIMARY KEY,
    nombre    NVARCHAR(200) NOT NULL,
    telefono  NVARCHAR(50)  NULL,
    creado_en DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE dbo.proveedores (
    id        INT IDENTITY(1,1) NOT NULL CONSTRAINT proveedores_pkey PRIMARY KEY,
    nombre    NVARCHAR(200) NOT NULL,
    telefono  NVARCHAR(50)  NULL,
    creado_en DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET()
);

-- Categorías de producto. Combustible y Aceite son del sistema: llevan una
-- clave fija de la que dependen las pantallas (solo Combustible suma en las
-- cifras de galones; Aceite es Control de aceite y el valor de lubricante de
-- Despachos), no se borran y se pueden renombrar. Las demás, sin clave, son
-- generales: aparecen en todo pero no suman en combustible ni en aceite.
CREATE TABLE dbo.categorias (
    id        INT IDENTITY(1,1) NOT NULL CONSTRAINT categorias_pkey PRIMARY KEY,
    nombre    NVARCHAR(60) COLLATE Modern_Spanish_CI_AI NOT NULL
        CONSTRAINT categorias_nombre_key UNIQUE,
    clave     VARCHAR(20) NULL
        CONSTRAINT categorias_clave_check CHECK (clave IN ('combustible', 'aceite')),
    creado_en DATETIME2 NOT NULL CONSTRAINT categorias_creado_en_df DEFAULT SYSUTCDATETIME()
);
CREATE UNIQUE INDEX categorias_clave_key ON dbo.categorias (clave) WHERE clave IS NOT NULL;

INSERT INTO dbo.categorias (nombre, clave) VALUES (N'Combustible', 'combustible'), (N'Aceite', 'aceite');

CREATE TABLE dbo.productos (
    id     INT IDENTITY(1,1) NOT NULL CONSTRAINT productos_pkey PRIMARY KEY,
    nombre NVARCHAR(200) NOT NULL CONSTRAINT productos_nombre_key UNIQUE,
    -- Unidad en la que se compra y se vende: 'gal' (combustibles) o 'caja' (aceite).
    -- No cambia una vez que el producto tiene compras o cotizaciones.
    unidad VARCHAR(10) NOT NULL
        CONSTRAINT productos_unidad_df DEFAULT 'gal'
        CONSTRAINT productos_unidad_check CHECK (unidad IN ('gal', 'caja')),
    -- Independiente de la unidad (un producto en cajas no siempre es aceite) y
    -- se puede cambiar aunque tenga historial: no reinterpreta ninguna cantidad.
    categoria_id INT NOT NULL
        CONSTRAINT productos_categoria_id_fkey REFERENCES dbo.categorias (id)
);

/* ---------- Compras ---------- */

CREATE TABLE dbo.compras (
    id             INT IDENTITY(1,1) NOT NULL CONSTRAINT compras_pkey PRIMARY KEY,
    proveedor_id   INT NOT NULL,
    fecha          DATE NOT NULL,
    numero_factura NVARCHAR(100) NULL,
    valor_factura  DECIMAL(14,2) NOT NULL,
    creado_en      DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    CONSTRAINT compras_valor_factura_check CHECK (valor_factura >= 0),
    CONSTRAINT compras_proveedor_id_fkey FOREIGN KEY (proveedor_id) REFERENCES dbo.proveedores(id)
);

CREATE INDEX compras_fecha_idx     ON dbo.compras (fecha DESC);
CREATE INDEX compras_proveedor_idx ON dbo.compras (proveedor_id);

CREATE TABLE dbo.lotes_compra (
    id                  INT IDENTITY(1,1) NOT NULL CONSTRAINT lotes_compra_pkey PRIMARY KEY,
    producto_id         INT NOT NULL,
    cantidad_comprada   DECIMAL(18,4) NOT NULL,
    precio_unitario     DECIMAL(18,4) NOT NULL,
    cantidad_disponible DECIMAL(18,4) NOT NULL,
    creado_en           DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    compra_id           INT NOT NULL,
    CONSTRAINT lotes_compra_compra_id_fkey   FOREIGN KEY (compra_id)   REFERENCES dbo.compras(id) ON DELETE CASCADE,
    CONSTRAINT lotes_compra_producto_id_fkey FOREIGN KEY (producto_id) REFERENCES dbo.productos(id)
);

CREATE INDEX lotes_compra_compra_idx ON dbo.lotes_compra (compra_id);

CREATE TABLE dbo.pagos_proveedor (
    id        INT IDENTITY(1,1) NOT NULL CONSTRAINT pagos_proveedor_pkey PRIMARY KEY,
    fecha     DATE NOT NULL,
    monto     DECIMAL(18,4) NOT NULL,
    creado_en DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    compra_id INT NOT NULL,
    CONSTRAINT pagos_proveedor_compra_id_fkey FOREIGN KEY (compra_id) REFERENCES dbo.compras(id) ON DELETE CASCADE
);

CREATE INDEX pagos_proveedor_compra_idx ON dbo.pagos_proveedor (compra_id);

/* ---------- Ventas ---------- */

CREATE TABLE dbo.ventas (
    id              INT IDENTITY(1,1) NOT NULL CONSTRAINT ventas_pkey PRIMARY KEY,
    lote_compra_id  INT NOT NULL,
    cliente_id      INT NOT NULL,
    fecha           DATE NOT NULL,
    numero_factura  NVARCHAR(100) NULL,
    cantidad        DECIMAL(18,4) NOT NULL,
    precio_unitario DECIMAL(18,4) NOT NULL,
    valor_total     DECIMAL(18,4) NOT NULL,
    saldo_pendiente DECIMAL(18,4) NOT NULL,
    creado_en       DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    detalle         NVARCHAR(MAX) NULL,
    CONSTRAINT ventas_cliente_id_fkey     FOREIGN KEY (cliente_id)     REFERENCES dbo.clientes(id),
    CONSTRAINT ventas_lote_compra_id_fkey FOREIGN KEY (lote_compra_id) REFERENCES dbo.lotes_compra(id)
);

CREATE TABLE dbo.pagos_cliente (
    id        INT IDENTITY(1,1) NOT NULL CONSTRAINT pagos_cliente_pkey PRIMARY KEY,
    venta_id  INT NOT NULL,
    fecha     DATE NOT NULL,
    monto     DECIMAL(18,4) NOT NULL,
    creado_en DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    CONSTRAINT pagos_cliente_venta_id_fkey FOREIGN KEY (venta_id) REFERENCES dbo.ventas(id)
);

/* ---------- Cotizaciones ---------- */

CREATE TABLE dbo.cotizaciones (
    id         INT IDENTITY(1,1) NOT NULL CONSTRAINT cotizaciones_pkey PRIMARY KEY,
    cliente_id INT NOT NULL,
    fecha      DATE NOT NULL,
    detalle    NVARCHAR(MAX) NULL,
    estado     NVARCHAR(20) NOT NULL DEFAULT N'pendiente',
    venta_id   INT NULL,
    creado_en  DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    CONSTRAINT cotizaciones_estado_check CHECK (estado IN (N'pendiente', N'aceptada', N'rechazada')),
    CONSTRAINT cotizaciones_cliente_id_fkey FOREIGN KEY (cliente_id) REFERENCES dbo.clientes(id),
    CONSTRAINT cotizaciones_venta_id_fkey   FOREIGN KEY (venta_id)   REFERENCES dbo.ventas(id)
);

CREATE TABLE dbo.cotizacion_items (
    id              INT IDENTITY(1,1) NOT NULL CONSTRAINT cotizacion_items_pkey PRIMARY KEY,
    cotizacion_id   INT NOT NULL,
    producto_id     INT NOT NULL,
    cantidad        DECIMAL(14,2) NOT NULL,
    precio_unitario DECIMAL(14,2) NOT NULL,
    venta_id        INT NULL,
    creado_en       DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    CONSTRAINT cotizacion_items_cantidad_check        CHECK (cantidad > 0),
    CONSTRAINT cotizacion_items_precio_unitario_check CHECK (precio_unitario >= 0),
    CONSTRAINT cotizacion_items_cotizacion_id_fkey FOREIGN KEY (cotizacion_id) REFERENCES dbo.cotizaciones(id) ON DELETE CASCADE,
    CONSTRAINT cotizacion_items_producto_id_fkey   FOREIGN KEY (producto_id)   REFERENCES dbo.productos(id),
    CONSTRAINT cotizacion_items_venta_id_fkey      FOREIGN KEY (venta_id)      REFERENCES dbo.ventas(id) ON DELETE SET NULL
);

CREATE INDEX cotizacion_items_cotizacion_idx ON dbo.cotizacion_items (cotizacion_id);

/* ---------- Recuperación de contraseña ---------- */

-- Enlaces enviados por correo. Solo se guarda el hash SHA-256 del token.
CREATE TABLE dbo.restablecimientos_contrasena (
    id          INT IDENTITY(1,1) NOT NULL CONSTRAINT restablecimientos_contrasena_pkey PRIMARY KEY,
    usuario_id  INT NOT NULL,
    token_hash  CHAR(64) NOT NULL CONSTRAINT restablecimientos_contrasena_token_key UNIQUE,
    creado_en   DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
    expira_en   DATETIMEOFFSET(3) NOT NULL,
    usado_en    DATETIMEOFFSET(3) NULL,
    CONSTRAINT restablecimientos_contrasena_usuario_id_fkey
        FOREIGN KEY (usuario_id) REFERENCES dbo.usuarios(id) ON DELETE CASCADE
);

CREATE INDEX restablecimientos_contrasena_usuario_idx
    ON dbo.restablecimientos_contrasena (usuario_id, creado_en);
