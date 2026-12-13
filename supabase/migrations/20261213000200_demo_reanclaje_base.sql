-- Corrige la fecha de vigencia del conjunto base de la demo.
--
-- La versión 2 del reanclaje calculaba el desplazamiento contra el precio más
-- nuevo de toda la tabla. Como los cortes semanales ya quedaban en la fecha de
-- hoy, el delta daba cero y las filas base no se movían: el comparador seguía
-- publicando el precio con la fecha vieja aunque la portada mostrara la nueva.
--
-- Esta migración no depende del delta. Mueve a hoy las filas base, que son las
-- únicas cuyo registro y vigencia no coinciden: los cortes que genera el
-- reanclaje llevan las dos fechas iguales.

update public.precios
set fecha_inicio_vigencia = current_date,
    vigente_desde         = current_date
where estado_validacion = 'aprobado'
  and vigente_desde <> fecha_registro::date
  and vigente_desde < current_date;

-- Verificación esperada:
--   select max(vigente_desde) from public.precios where estado_validacion = 'aprobado';
-- Debe devolver la fecha de hoy.
