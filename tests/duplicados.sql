-- Prueba la regla de «un pago, una vez» con un usuario inventado. Todo se deshace al final.
-- python supabase/supa.py sql tests/duplicados.sql   → «todo bien»
do $$
declare u uuid := gen_random_uuid(); r jsonb; n int; k text;
begin
  insert into auth.users (id, email) values (u, 'prueba-' || u || '@ejemplo.invalid');
  insert into public.perfiles (user_id, email) values (u, 'prueba-' || u || '@ejemplo.invalid') on conflict do nothing;
  create temp table paso (fuente text, h text, m numeric, c text, tj text, ex jsonb, f text, tipo text, espera text, que text, orden serial) on commit drop;
  insert into paso (fuente, h, m, c, tj, ex, f, tipo, espera, que) values
    ('W','14:00',120,'OXXO VERONA',null,'{"cartera":"Like U","banco":"santander"}','2026-12-23','compra','nuevo','Apple Pay'),
    ('N','14:01',120,'OXXO',null,'{"banco":"santander"}','2026-12-23','compra','junto','la notificación del mismo pago'),
    ('C','13:59',120,'OXXO GAS VERONA','4021','{"cb":"1.20"}','2026-12-23','compra','junto','el correo del mismo pago'),
    ('V','14:02',120,'OXXO VERONA',null,'{"cartera":"Like U","banco":"santander"}','2026-12-23','compra','junto','la notificación de Wallet'),
    ('C','14:06',120,'OXXO GAS VERONA','4021','{}','2026-12-23','compra','nuevo','segundo café igual: otro correo es otro pago'),
    ('W','15:00',120,'OXXO VERONA',null,'{"cartera":"Joy Banamex","banco":"banamex"}','2026-12-23','compra','nuevo','mismo monto en otro banco'),
    ('N','15:01',120,'OXXO','3579','{"banco":"bbva"}','2026-12-23','compra','nuevo','mismo monto y minuto, tercer banco'),
    ('N','15:02',120,'OXXO','5591','{"banco":"banamex"}','2026-12-23','compra','junto','notificación de la Joy'),
    ('C','20:00',50,'TACOS','4021','{}','2026-12-23','compra','nuevo','correo primero'),
    ('W','20:03',50,'TACOS EL PASTOR',null,'{"cartera":"Like U","banco":"santander"}','2026-12-23','compra','junto','Apple Pay después del correo'),
    ('W','23:58',75,'BAR',null,'{"cartera":"Like U","banco":"santander"}','2026-12-23','compra','nuevo','antes de medianoche'),
    ('C','00:02',75,'BAR CENTRO','4021','{}','2026-12-24','compra','junto','correo pasada la medianoche'),
    ('W','10:00',30,'CAFE',null,'{"cartera":"Like U","banco":"santander"}','2026-12-24','compra','nuevo','café de la mañana'),
    ('C','12:30',30,'OTRA TIENDA','4021','{}','2026-12-24','compra','nuevo','mismo monto dos horas después en otro lugar'),
    ('N','12:31',30,'RETIRO','4021','{"banco":"santander"}','2026-12-24','retiro','nuevo','un retiro no es una compra');
  for r in select to_jsonb(p) from paso p order by orden loop
    k := r->>'orden';
    n := (public.guardar_movimiento(u, jsonb_build_object('id', 't' || k, 'f', r->>'f', 'h', r->>'h', 'm', r->'m', 'tipo', r->>'tipo', 'c', r->>'c', 'tj', r->>'tj', 'clave', 'C:' || (r->>'c') || '-PRUEBA', 'cat_auto', 'otros', 'fmt', case when r->>'fuente' = 'C' then 'A' else r->>'fuente' end, 'extra', r->'ex'), r->>'fuente')->>'estado' = r->>'espera')::int;
    if n <> 1 then raise exception 'FALLA paso %: % (esperaba %)', k, r->>'que', r->>'espera'; end if;
  end loop;
  -- El primero quedó con lo mejor de cada aviso y la tarjeta aprendida
  perform 1 from public.movimientos where user_id = u and id = 't1' and c = 'OXXO GAS VERONA' and tj = '4021' and h = '13:59' and fmt = 'A' and extra->>'cb' = '1.20' and extra->>'fuentes' = 'WNCV' and extra->>'correo' = 't3';
  if not found then raise exception 'FALLA mezcla: %', (select to_jsonb(m) from public.movimientos m where user_id = u and id = 't1'); end if;
  perform 1 from public.movimientos where user_id = u and id = 't13' and tj = '4021';
  if not found then raise exception 'FALLA: no aprendió qué tarjeta es «Like U»'; end if;
  -- La tarjeta se deduce sola y, si el banco dice otra, se corrige
  update public.perfiles set tarjetas_banco = '{"3579":{"banco":"bbva","tipo":"credito"},"710":{"banco":"banamex","tipo":"debito"}}' where user_id = u;
  perform public.guardar_movimiento(u, '{"id":"s1","f":"2026-12-26","h":"10:00","m":11,"tipo":"compra","c":"A","clave":"C:A","fmt":"W","extra":{"cartera":"BBVA Crédito","banco":"bbva"}}', 'W');
  perform public.guardar_movimiento(u, '{"id":"s2","f":"2026-12-26","h":"11:00","m":12,"tipo":"compra","c":"B","clave":"C:B","fmt":"W","extra":{"cartera":"Banamex Oro","banco":"banamex"}}', 'W');
  select string_agg(tj || coalesce(extra->>'sup', '-'), ',' order by id) into k from public.movimientos where user_id = u and id in ('s1', 's2');
  if k <> '35791,Banamex Oro-' then raise exception 'FALLA deducción: %', k; end if;
  if public.guardar_movimiento(u, '{"id":"s3","f":"2026-12-26","h":"10:01","m":11,"tipo":"compra","c":"A","tj":"7777","clave":"C:A","fmt":"N","extra":{"banco":"bbva"}}', 'N')->>'estado' <> 'junto' then raise exception 'FALLA: la suposición impidió unir'; end if;
  perform public.guardar_movimiento(u, '{"id":"s4","f":"2026-12-27","h":"10:00","m":13,"tipo":"compra","c":"A","clave":"C:A","fmt":"W","extra":{"cartera":"BBVA Crédito","banco":"bbva"}}', 'W');
  select string_agg(tj || coalesce(extra->>'sup', '-'), ',' order by id) into k from public.movimientos where user_id = u and id in ('s1', 's4');
  if k <> '7777-,7777-' then raise exception 'FALLA corrección: %', k; end if;
  -- El mismo atajo disparado dos veces seguidas, y el mismo correo leído otra vez
  r := '{"f":"2026-12-24","h":"18:00","m":99,"tipo":"compra","c":"CINE","clave":"C:CINE","fmt":"W","extra":{"cartera":"Like U"}}';
  if public.guardar_movimiento(u, r || '{"id":"r1"}', 'W')->>'estado' <> 'nuevo' or public.guardar_movimiento(u, r || '{"id":"r2"}', 'W')->>'estado' <> 'repetido' then raise exception 'FALLA doble disparo'; end if;
  if public.guardar_movimiento(u, '{"id":"t3","f":"2026-12-23","h":"13:59","m":120,"tipo":"compra","c":"X","clave":"C:X","extra":{}}', 'C')->>'estado' <> 'repetido' then raise exception 'FALLA correo repetido'; end if;
  -- Rechazado: quita sólo lo que nadie más confirmó
  k := public.quitar_rechazado(u, 99, 'santander');
  if k is distinct from 'r1' or exists (select 1 from public.movimientos where user_id = u and id = 'r1') then raise exception 'FALLA rechazado: %', k; end if;
  if public.quitar_rechazado(u, 50, 'santander') is not null then raise exception 'FALLA: quitó un pago confirmado'; end if;
  -- Sin aviso del banco después de día y medio
  update public.movimientos set creado = now() - interval '2 days' where user_id = u and id = 't13';
  perform public.revisar_sin_confirmar(u);
  select count(*) into n from public.movimientos where user_id = u and extra->>'revisar' = 'cobro';
  if n <> 1 then raise exception 'FALLA sin confirmar: %', n; end if;
  raise exception 'todo bien';
end $$;
