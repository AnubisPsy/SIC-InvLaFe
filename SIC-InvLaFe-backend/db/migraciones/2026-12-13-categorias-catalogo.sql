/* =============================================================================
   Migración: las categorías de producto pasan a ser un catálogo.

   Requiere la migración 2026-12-12-categoria-de-productos.sql (la columna
   productos.categoria). Aplicar una vez en cada base (sic_invlafe_pruebas y
   sic_invlafe) antes de desplegar el backend que la usa. Es idempotente: cada
   paso comprueba si ya se hizo, así que se puede volver a correr si se corta.

     sqlcmd -S <servidor> -d <base> -U <usuario> -C -i <este archivo>

   - Tabla categorias (id, nombre único sin distinguir mayúsculas ni acentos,
     clave). Combustible y Aceite son las categorías del sistema: llevan una
     clave fija ('combustible', 'aceite') de la que dependen las pantallas
     (cifras de galones, Control de aceite, valores de Despachos). Las que se
     creen después no llevan clave.
   - productos.categoria (texto) pasa a productos.categoria_id, con clave
     foránea a categorias. Cada producto conserva su categoría: 'combustible'
     va a Combustible y 'aceite' a Aceite.
   - Al final imprime los productos con su categoría, para revisarlos.
   ============================================================================= */

:on error exit
SET NOCOUNT ON;
GO

/* 1. Tabla de categorías, con las dos del sistema. */
IF OBJECT_ID(N'dbo.categorias', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.categorias (
        id        INT IDENTITY(1,1) NOT NULL CONSTRAINT categorias_pkey PRIMARY KEY,
        nombre    NVARCHAR(60) COLLATE Modern_Spanish_CI_AI NOT NULL
            CONSTRAINT categorias_nombre_key UNIQUE,
        clave     VARCHAR(20) NULL
            CONSTRAINT categorias_clave_check CHECK (clave IN ('combustible', 'aceite')),
        creado_en DATETIME2 NOT NULL CONSTRAINT categorias_creado_en_df DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX categorias_clave_key ON dbo.categorias (clave) WHERE clave IS NOT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.categorias WHERE clave = 'combustible')
    INSERT INTO dbo.categorias (nombre, clave) VALUES (N'Combustible', 'combustible');
IF NOT EXISTS (SELECT 1 FROM dbo.categorias WHERE clave = 'aceite')
    INSERT INTO dbo.categorias (nombre, clave) VALUES (N'Aceite', 'aceite');
GO

/* 2. Columna nueva en productos. */
IF COL_LENGTH(N'dbo.productos', N'categoria_id') IS NULL
    ALTER TABLE dbo.productos ADD categoria_id INT NULL;
GO

/* 3. Convierte la columna de texto y la quita. En EXEC: si ya no existe, el
      lote no debe fallar al compilarse. */
IF COL_LENGTH(N'dbo.productos', N'categoria') IS NOT NULL
BEGIN
    EXEC (N'
        UPDATE p
           SET categoria_id = c.id
          FROM dbo.productos p
          JOIN dbo.categorias c ON c.clave = p.categoria
         WHERE p.categoria_id IS NULL;
    ');
    IF OBJECT_ID(N'dbo.productos_categoria_check', N'C') IS NOT NULL
        ALTER TABLE dbo.productos DROP CONSTRAINT productos_categoria_check;
    IF OBJECT_ID(N'dbo.productos_categoria_df', N'D') IS NOT NULL
        ALTER TABLE dbo.productos DROP CONSTRAINT productos_categoria_df;
    ALTER TABLE dbo.productos DROP COLUMN categoria;
END
GO

/* 4. Ningún producto sin categoría: los que falten, a Combustible. */
UPDATE dbo.productos
   SET categoria_id = (SELECT id FROM dbo.categorias WHERE clave = 'combustible')
 WHERE categoria_id IS NULL;
GO

/* 5. Obligatoria y con clave foránea. */
IF EXISTS (SELECT 1 FROM sys.columns
            WHERE object_id = OBJECT_ID(N'dbo.productos') AND name = N'categoria_id' AND is_nullable = 1)
    ALTER TABLE dbo.productos ALTER COLUMN categoria_id INT NOT NULL;
GO

IF OBJECT_ID(N'dbo.productos_categoria_id_fkey', N'F') IS NULL
    ALTER TABLE dbo.productos
        ADD CONSTRAINT productos_categoria_id_fkey FOREIGN KEY (categoria_id) REFERENCES dbo.categorias (id);
GO

SELECT c.nombre AS categoria, c.clave, p.id, p.nombre AS producto, p.unidad
  FROM dbo.productos p
  JOIN dbo.categorias c ON c.id = p.categoria_id
 ORDER BY c.id, p.nombre;
