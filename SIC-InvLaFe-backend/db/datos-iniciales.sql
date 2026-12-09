-- Datos mínimos para una base nueva de SIC-InvLaFe (SQL Server).
-- Se ejecuta una sola vez, después de db/esquema.sql. Se puede repetir sin
-- duplicar nada.
--
-- Crea los 10 módulos del sistema y el rol Administrador con todos los
-- permisos. El primer usuario se crea después con la herramienta
-- crear-admin (ver README).

insert into dbo.modulos (nombre)
select v.nombre
  from (values
    (N'pago_proveedor'), (N'control_carga'), (N'cobro_clientes'), (N'cuadre_galones'),
    (N'control_aceite'), (N'cotizaciones'), (N'clientes'), (N'proveedores'),
    (N'productos'), (N'usuarios_roles')
  ) as v(nombre)
 where not exists (select 1 from dbo.modulos m where m.nombre = v.nombre);

if not exists (select 1 from dbo.roles where nombre = N'Administrador')
  insert into dbo.roles (nombre) values (N'Administrador');

insert into dbo.permisos_rol (rol_id, modulo_id, puede_ver, puede_crear, puede_editar, puede_eliminar)
select r.id, m.id, 1, 1, 1, 1
  from dbo.roles r cross join dbo.modulos m
 where r.nombre = N'Administrador'
   and not exists (
     select 1 from dbo.permisos_rol pr where pr.rol_id = r.id and pr.modulo_id = m.id
   );
