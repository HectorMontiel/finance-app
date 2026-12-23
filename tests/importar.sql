-- Importar un archivo no repite lo que ya estaba. Todo se deshace al final (raise).
do $$
declare u uuid := gen_random_uuid(); r jsonb; n int;
begin
  insert into auth.users (id, instance_id, aud, role, email) values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u || '@example.com');
  insert into public.perfiles (user_id, email) values (u, u || '@example.com');
  insert into public.movimientos (user_id, id, f, m, tipo, c, tj, clave, cat_auto, fmt, extra) values
    (u, 'a', '2026-12-01', 50, 'compra', 'OXXO', '4021', 'C:OXXO', 'super', 'W', '{"fuentes":"W"}'),
    (u, 'b', '2026-12-05', 300, 'transferencia', 'CUENTA ·1234', null, 'T:CUENTA ·1234', 'transferencias', 'S', '{}');
  r := public.importar_movimientos(u, '[
    {"f":"2026-12-02","m":50,"tipo":"compra","c":"OXXO 2","clave":"C:OXXO","cat_auto":"super"},
    {"f":"2026-12-01","m":50,"tipo":"compra","c":"OXXO","tj":"4021","clave":"C:OXXO","cat_auto":"super"},
    {"f":"2026-12-07","m":300,"tipo":"compra","c":"SPEI","clave":"C:SPEI","cat_auto":"otros"},
    {"f":"2026-12-01","m":50,"tipo":"compra","c":"OTRA TARJETA","tj":"3579","clave":"C:OTRA","cat_auto":"otros"},
    {"f":"2026-12-05","m":300,"tipo":"deposito","c":"NOMINA","clave":"E:NOMINA","cat_auto":"ingreso"}]', 'l1');
  if r->>'nuevos' <> '3' or r->>'repetidos' <> '2' then raise exception 'primera vez: %', r; end if;
  r := public.importar_movimientos(u, '[
    {"f":"2026-12-02","m":50,"tipo":"compra","c":"OXXO 2","clave":"C:OXXO","cat_auto":"super"},
    {"f":"2026-12-05","m":300,"tipo":"deposito","c":"NOMINA","clave":"E:NOMINA","cat_auto":"ingreso"}]', 'l2');
  if r->>'nuevos' <> '0' then raise exception 'mismo archivo otra vez: %', r; end if;
  -- Una tarjeta sin número (clave = banco) no se confunde con la de otro banco.
  r := public.importar_movimientos(u, '[{"f":"2026-11-02","m":77,"tipo":"compra","c":"TIENDA","tj":"NU","clave":"C:TIENDA","cat_auto":"otros"}]', 'l3');
  r := public.importar_movimientos(u, '[{"f":"2026-11-02","m":77,"tipo":"compra","c":"TIENDA","tj":"6120","clave":"C:TIENDA","cat_auto":"otros"}]', 'l4');
  if r->>'nuevos' <> '1' then raise exception 'mezcló dos bancos: %', r; end if;
  r := public.importar_movimientos(u, '[{"f":"2026-11-02","m":77,"tipo":"compra","c":"TIENDA","tj":"NU","clave":"C:TIENDA","cat_auto":"otros"}]', 'l5');
  if r->>'nuevos' <> '0' then raise exception 'repitió la misma tarjeta: %', r; end if;
  if public.deshacer_importacion(u, 'l3') + public.deshacer_importacion(u, 'l4') <> 2 then raise exception 'deshacer l3 y l4'; end if;
  n := public.deshacer_importacion(u, 'l1');
  if n <> 3 or (select count(*) from public.movimientos where user_id = u) <> 2 then raise exception 'deshacer: %', n; end if;
  if has_function_privilege('authenticated', 'public.importar_movimientos(uuid,jsonb,text)', 'execute') then raise exception 'permiso de más'; end if;
  raise exception 'todo bien';
end $$;
