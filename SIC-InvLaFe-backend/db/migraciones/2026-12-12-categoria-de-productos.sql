/* =============================================================================
   Migración: categoría de cada producto (combustible o aceite).

   Aplicar una vez en cada base (sic_invlafe_pruebas y sic_invlafe) antes de
   desplegar el backend que la usa. Es idempotente: si la columna ya existe, no
   hace nada (y no toca las categorías que ya se hayan elegido).

     sqlcmd -S <servidor> -d <base> -U <usuario> -C -i <este archivo>

   - productos.categoria: obligatoria, 'combustible' por defecto y solo admite
     'combustible' o 'aceite'. Decide qué compras ve Control de aceite y qué
     ventas van al valor de lubricante del reporte de Despachos.
   - Es independiente de la unidad: un producto en cajas no siempre es aceite,
     así que la unidad no se usa para nada aquí.
   - Valor inicial: los productos cuyo nombre contiene «aceite» o «lubricante»
     (lo que el sistema usaba hasta ahora para encontrar el aceite) pasan a
     'aceite'. Es la única vez que se mira el nombre. Revisa la lista que se
     imprime al final: cualquier ajuste se hace después desde Catálogos →
     Productos, aunque el producto tenga compras.
   ============================================================================= */

SET NOCOUNT ON;

IF COL_LENGTH(N'dbo.productos', N'categoria') IS NULL
BEGIN
    ALTER TABLE dbo.productos
        ADD categoria VARCHAR(20) NOT NULL
            CONSTRAINT productos_categoria_df DEFAULT 'combustible'
            CONSTRAINT productos_categoria_check CHECK (categoria IN ('combustible', 'aceite'));

    -- En un lote aparte: la columna recién creada no existe para el resto del lote.
    EXEC (N'
        UPDATE dbo.productos
           SET categoria = ''aceite''
        OUTPUT inserted.id, inserted.nombre, inserted.unidad, inserted.categoria
         WHERE nombre LIKE N''%aceite%'' COLLATE Latin1_General_CI_AI
            OR nombre LIKE N''%lubricante%'' COLLATE Latin1_General_CI_AI;
    ');
END
GO

SELECT id, nombre, unidad, categoria FROM dbo.productos ORDER BY categoria, nombre;
