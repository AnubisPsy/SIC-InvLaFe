/* =============================================================================
   Migración: tabla de enlaces de recuperación de contraseña.

   Aplicar una vez en cada base (sic_invlafe_pruebas y sic_invlafe) antes de
   desplegar el backend que la usa. Es idempotente: si la tabla ya existe, no
   hace nada.

     sqlcmd -S <servidor> -d <base> -U <usuario> -C -i <este archivo>

   Solo se guarda el hash SHA-256 del token, nunca el token: con una copia de
   la base no se puede armar un enlace válido.
   ============================================================================= */

IF OBJECT_ID(N'dbo.restablecimientos_contrasena', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.restablecimientos_contrasena (
        id          INT IDENTITY(1,1) NOT NULL CONSTRAINT restablecimientos_contrasena_pkey PRIMARY KEY,
        usuario_id  INT NOT NULL,
        -- SHA-256 del token en hexadecimal.
        token_hash  CHAR(64) NOT NULL CONSTRAINT restablecimientos_contrasena_token_key UNIQUE,
        creado_en   DATETIMEOFFSET(3) NOT NULL DEFAULT SYSDATETIMEOFFSET(),
        expira_en   DATETIMEOFFSET(3) NOT NULL,
        -- Se marca al usarlo o al pedir otro: un enlace sirve una sola vez.
        usado_en    DATETIMEOFFSET(3) NULL,
        CONSTRAINT restablecimientos_contrasena_usuario_id_fkey
            FOREIGN KEY (usuario_id) REFERENCES dbo.usuarios(id) ON DELETE CASCADE
    );

    CREATE INDEX restablecimientos_contrasena_usuario_idx
        ON dbo.restablecimientos_contrasena (usuario_id, creado_en);
END
