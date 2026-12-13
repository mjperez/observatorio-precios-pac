-- Reanclaje de los datos de prueba a la fecha de la demo (versión 2).
--
-- La 0019 quedó obsoleta cuando el sprint 3 agregó la columna fecha_inicio_vigencia
-- y el trigger fn_sincronizar_oferta_precio, que copia esa columna sobre
-- vigente_desde en cada insert y update. Con el trigger activo el desplazamiento
-- se perdía: fecha_registro avanzaba, pero la fecha de vigencia volvía al valor
-- anterior, así que el comparador seguía publicando el precio con la fecha vieja
-- mientras la portada mostraba la nueva. Además los cortes entraban como
-- pendientes y llenaban la bandeja de validación con registros que nadie cargó.
--
-- Esta versión mueve la columna que el trigger usa como fuente, marca los cortes
-- como aprobados y limpia los que dejó la corrida anterior.

-- 1. Cortes de corridas anteriores. Se reconocen por la hora del registro y por
--    dos estados posibles: consistentes (los de esta versión) o pendientes (los
--    que dejó la 0019 con la fecha aplanada).
delete from public.precios
where fecha_registro::time = time '10:00'
  and (
    vigente_desde = fecha_registro::date
    or (origen = 'manual' and estado_validacion = 'pendiente')
  );

-- 2. Desplazamiento del conjunto base hasta hoy.
with delta as (
  select greatest((current_date - max(vigente_desde))::integer, 0) as dias
  from public.precios
)
update public.precios pr
set fecha_inicio_vigencia = coalesce(pr.fecha_inicio_vigencia, pr.vigente_desde) + d.dias,
    vigente_desde         = pr.vigente_desde + d.dias,
    fecha_registro        = pr.fecha_registro + make_interval(days => d.dias)
from delta d
where d.dias > 0;

-- 3. Cortes históricos, uno por semana, publicados desde el inicio.
insert into public.precios
  (valor, id_producto, id_comercio, fecha_registro, vigente_desde,
   fecha_inicio_vigencia, origen, estado_validacion)
select greatest(
         round((a.valor * (1 + 0.015 * s.semana * ((a.id_comercio % 3) - 1))) / 10) * 10,
         10
       ),
       a.id_producto,
       a.id_comercio,
       (current_date - (s.semana * 7))::timestamp + time '10:00',
       current_date - (s.semana * 7),
       current_date - (s.semana * 7),
       'manual',
       'aprobado'
from (
  select distinct on (pr.id_producto, pr.id_comercio)
         pr.id_producto, pr.id_comercio, pr.valor
  from public.precios pr
  order by pr.id_producto, pr.id_comercio, pr.vigente_desde desc, pr.id_precio desc
) a
cross join generate_series(1, 8) as s(semana)
where not exists (
  select 1 from public.precios h
  where h.id_producto = a.id_producto
    and h.id_comercio = a.id_comercio
    and h.vigente_desde = current_date - (s.semana * 7)
);

-- Verificación esperada después de correr:
--   select max(vigente_desde), count(*) filter (where estado_validacion = 'pendiente')
--   from public.precios;
-- La fecha debe ser la de hoy y la cola de pendientes debe quedar vacía.
