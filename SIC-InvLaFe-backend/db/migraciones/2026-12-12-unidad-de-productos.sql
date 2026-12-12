/* =============================================================================
   Migración: unidad de medida de cada producto.

   Aplicar una vez en cada base (sic_invlafe_pruebas y sic_invlafe) antes de
   desplegar el backend que la usa. Es idempotente: si la columna ya existe, no
   hace nada.

     sqlcmd -S <servidor> -d <base> -U <usuario> -C -i <este archivo>

   - productos.unidad: obligatoria, 'gal' por defecto (todos los productos que
     ya existen quedan en galones) y solo admite las unidades que conoce el
     sistema ('gal', 'caja').
   - El aceite se mide en cajas: los productos cuyo nombre es aceite o
     lubricante (los mismos alias que usa el sistema) pasan a 'caja'. Después
     ya no se podrá cambiar la unidad de un producto con compras o
     cotizaciones, así que este es el momento. Revisa la lista que se imprime.
   ============================================================================= */

SET NOCOUNT ON;

IF COL_LENGTH(N'dbo.productos', N'unidad') IS NULL
BEGIN
    ALTER TABLE dbo.productos
        ADD unidad VARCHAR(10) NOT NULL
            CONSTRAINT productos_unidad_df DEFAULT 'gal'
            CONSTRAINT productos_unidad_check CHECK (unidad IN ('gal', 'caja'));

    -- En un lote aparte: la columna recién creada no existe para el resto del lote.
    EXEC (N'
        UPDATE dbo.productos
           SET unidad = ''caja''
        OUTPUT inserted.id, inserted.nombre, inserted.unidad
         WHERE nombre LIKE N''%aceite%'' COLLATE Latin1_General_CI_AI
            OR nombre LIKE N''%lubricante%'' COLLATE Latin1_General_CI_AI;
    ');
END
GO

SELECT id, nombre, unidad FROM dbo.productos ORDER BY nombre;
