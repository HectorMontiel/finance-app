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
  -- Wallet avisa horas después y con otro nombre (caso real del 30-dic-2026)
  create temp table tarde (orden serial, dia text, h text, fuente text, m numeric, c text, tj text, espera text, duda boolean, que text) on commit drop;
  insert into tarde (dia, h, fuente, m, c, tj, espera, duda, que) values
    ('2026-12-10','21:56','N',517,'COMERCIO SIN NOMBRE','4021','nuevo',false,'notificación del banco'),
    ('2026-12-10','21:56','C',517,'MERCADOPAGO *AMOKAFE','4021','junto',false,'correo'),
    ('2026-12-11','01:41','V',517,'AMOKAFÉ, QUERÉTARO, QRO',null,'junto',false,'Wallet 3 h 45 después con otro nombre'),
    ('2026-12-11','03:00','V',517,'AMOKAFÉ, QUERÉTARO, QRO',null,'nuevo',true,'Wallet repite otra vez: duda, no se suma'),
    ('2026-12-12','10:00','C',88,'GRUPO XYZ SA','4021','nuevo',false,'correo con razón social'),
    ('2026-12-12','14:00','V',88,'LA ESQUINA',null,'nuevo',true,'Wallet tarde y el nombre no se parece'),
    ('2026-12-12','14:01','C',88,'LA ESQUINA','4021','junto',false,'el banco confirma que sí era otro: se quita la duda'),
    ('2026-12-13','09:30','V',61,'CAFE LUNA',null,'nuevo',false,'Wallet tarde, el correo aún no se lee'),
    ('2026-12-13','07:00','C',61,'MERCADOPAGO *LUNA','4021','junto',false,'el correo de ese pago'),
    ('2026-12-14','08:00','C',45,'OXXO UNO','4021','nuevo',false,'café del lunes con la tarjeta'),
    ('2026-12-15','07:30','V',45,'OXXO UNO',null,'junto',false,'al otro día con el teléfono, antes del correo'),
    ('2026-12-15','07:30','C',45,'OXXO UNO','4021','nuevo',false,'llega su correo: son dos pagos'),
    ('2026-12-16','12:00','V',72,'PANADERIA SOL',null,'nuevo',false,'Wallet avisó tarde'),
    ('2026-12-16','09:00','C',72,'INVERSIONES ABC','4021','nuevo',false,'mismo monto y nombre que no se parece'),
    ('2026-12-17','12:00','V',45,'TAQUERIA DIEZ',null,'nuevo',false,'dos días después, otro lugar: es otro pago');
  for r in select to_jsonb(p) from tarde p order by orden loop
    r := r || jsonb_build_object('res', public.guardar_movimiento(u, jsonb_build_object('id', 'z' || (r->>'orden'), 'f', r->>'dia', 'h', r->>'h', 'm', r->'m', 'tipo', 'compra', 'c', r->>'c', 'tj', r->>'tj', 'clave', 'C:' || (r->>'c'), 'cat_auto', 'otros', 'fmt', case when r->>'fuente' = 'C' then 'A' else r->>'fuente' end,
      'extra', case when r->>'fuente' = 'V' then '{"cartera":"Like U","banco":"santander"}' else '{"banco":"santander"}' end::jsonb), r->>'fuente'));
    update public.movimientos set extra = extra || '{"tV":"0"}' where user_id = u and extra ? 'tV';
    if r->'res'->>'estado' <> r->>'espera' or (r->'res' ? 'duda') <> (r->>'duda')::boolean then raise exception 'FALLA tarde %: % → %', r->>'orden', r->>'que', r->'res'; end if;
  end loop;
  select string_agg(id || coalesce(':' || (extra->>'doble'), ''), ',' order by id) into k from public.movimientos where user_id = u and extra->>'revisar' = 'doble';
  if k <> 'z13:z14,z4:z1' then raise exception 'FALLA dudas: %', k; end if;
  -- Un pago de estado de cuenta (fecha de cargo) y después su correo
  insert into public.movimientos (user_id, id, f, m, tipo, c, tj, clave, cat_auto, fmt, extra) values (u, 'ximp', '2026-12-20', 333, 'compra', 'LIBRERIA', '4021', 'C:LIBRERIA', 'otros', 'X', '{"fuentes":"X"}');
  if public.guardar_movimiento(u, '{"id":"zx","f":"2026-12-18","h":"10:00","m":333,"tipo":"compra","c":"LIBRERIA","tj":"4021","clave":"C:LIBRERIA","fmt":"A","extra":{}}', 'C')->>'estado' <> 'junto' then raise exception 'FALLA estado de cuenta'; end if;
  -- La huella: folio, rastreo y segundo exacto
  create temp table hue (orden serial, fuente text, h text, tipo text, ex jsonb, espera text, que text) on commit drop;
  insert into hue (fuente, h, tipo, ex, espera, que) values
    ('N','12:00','compra','{"aut":"272846","banco":"banamex"}','nuevo','con folio'),
    ('N','12:00','compra','{"aut":"272899","banco":"banamex"}','nuevo','mismo monto y minuto, otro folio: son dos'),
    ('N','12:05','compra','{"aut":"272846","banco":"banamex"}','repetido','el mismo folio otra vez'),
    ('C','18:00','compra','{"aut":"272899","banco":"banamex"}','junto','correo horas después con el folio del segundo'),
    ('C','20:10','compra','{"seg":"01"}','nuevo','20:10:01'),
    ('C','20:10','compra','{"seg":"30"}','nuevo','20:10:30: otro cobro igual'),
    ('C','20:10','compra','{"seg":"30"}','repetido','el banco mandó dos veces el correo de las 20:10:30'),
    ('C','09:22','deposito','{"ras":"085902355570335344"}','nuevo','depósito'),
    ('C','09:22','deposito','{"ras":"085902361180335341"}','nuevo','otro depósito igual, otro rastreo'),
    ('C','09:23','deposito','{"ras":"085902361180335341"}','repetido','mismo rastreo');
  for r in select to_jsonb(p) from hue p order by orden loop
    k := public.guardar_movimiento(u, jsonb_build_object('id', 'h' || (r->>'orden'), 'f', '2026-12-05', 'h', r->>'h', 'm', 1234, 'tipo', r->>'tipo', 'c', 'TIENDA AZUL', 'tj', case when r->'ex' ? 'banco' then '5591' else '4021' end, 'clave', 'C:TIENDA AZUL', 'cat_auto', 'otros', 'fmt', case when r->>'fuente' = 'C' then 'A' else 'N' end, 'extra', r->'ex'), r->>'fuente')->>'estado';
    if k <> r->>'espera' then raise exception 'FALLA huella %: % → %', r->>'orden', r->>'que', k; end if;
  end loop;
  raise exception 'todo bien';
end $$;
