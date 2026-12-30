-- Permisos y fila del robot de facturas. Termina en «todo bien» y no deja nada (la excepción deshace todo).
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); f1 uuid; f2 uuid; f3 uuid; j jsonb; v text; n int; ok boolean; t record;
begin
  insert into auth.users (id, instance_id, aud, role, email) select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p' || u || '@example.com' from unnest(array[a, b]) u;
  delete from public.facturas_robot;
  insert into public.facturas (user_id, estado, tienda) values (a, 'por', 'mcd') returning id into f1;
  insert into public.facturas (user_id, estado, tienda) values (a, 'por', 'oxxo') returning id into f2;
  insert into public.facturas_robot (id, user_id, tienda, uso, reg, creado) values (f1, a, 'mcd', 'S01', '605', now() - interval '2 minutes'), (f2, a, 'oxxo', 'S01', '605', now());
  -- se entregan en orden y una sola vez
  select * into t from public.tomar_factura(); if t.id <> f1 then raise exception 'FALLA orden'; end if;
  select * into t from public.tomar_factura(); if t.id <> f2 then raise exception 'FALLA segunda'; end if;
  select count(*) into n from public.tomar_factura(); if n <> 0 then raise exception 'FALLA: entregó de más'; end if;
  -- una a medias no se repite: se manda a revisar
  update public.facturas_robot set tomado = now() - interval '40 minutes' where id = f1;
  select count(*) into n from public.tomar_factura(); if n <> 0 then raise exception 'FALLA: repitió'; end if;
  perform 1 from public.facturas_robot where id = f1 and estado = 'revisar'; if not found then raise exception 'FALLA: no quedó en revisar'; end if;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.facturas_robot; if n <> 2 then raise exception 'FALLA: A ve %', n; end if;
  delete from public.facturas_robot; get diagnostics n = row_count; if n <> 0 then raise exception 'FALLA: canceló una que ya empezó'; end if;
  ok := false; begin insert into public.facturas_robot (id, user_id, tienda, uso, reg) values (f1, a, 'mcd', 'S01', '605'); exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: escribió directo'; end if;
  ok := false; begin perform public.tomar_factura(); exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: tomó pedidos'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.facturas_robot; if n <> 0 then raise exception 'FALLA: B ve %', n; end if;
  ok := public.tocar_robot(f2, '{"t":"toca","x":1,"y":2}'); if ok then raise exception 'FALLA: B tocó la de A'; end if;
  reset role;
  -- cualquier tienda, con su dirección; sin dirección de internet no entra
  insert into public.facturas (user_id, estado) values (a, 'por') returning id into f3;
  insert into public.facturas_robot (id, user_id, url, uso, reg) values (f3, a, 'https://factura.ejemplo.mx/', 'S01', '605');
  ok := false; begin update public.facturas_robot set url = 'javascript:1' where id = f3; exception when check_violation then ok := true; end; if not ok then raise exception 'FALLA: dirección'; end if;
  select * into t from public.tomar_factura(); if t.id <> f3 or t.url is null then raise exception 'FALLA: no entregó la dirección'; end if;
  -- la pantalla en vivo: la ve y la toca sólo su dueña, y cada toque se entrega una vez
  if public.mirar_robot(f3, 'IMG1', 460, 820) <> '[]' then raise exception 'FALLA: toques de la nada'; end if;
  set local role authenticated;
  select count(*) into n from public.ver_robot(f3, 0); if n <> 0 then raise exception 'FALLA: B vio la pantalla de A'; end if;
  ok := false; begin perform 1 from public.robot_pantalla; exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: leyó la tabla'; end if;
  ok := false; begin perform public.mirar_robot(f3, 'X', 1, 1); exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: cambió la pantalla'; end if;
  ok := false; begin perform public.aprender_robot('x.mx', true, null, null, null, null); exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: enseñó'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select x.img into v from public.ver_robot(f3, 0) x; if v <> 'IMG1' then raise exception 'FALLA: A no la ve'; end if;
  select x.img into v from public.ver_robot(f3, 1) x; if v is not null then raise exception 'FALLA: la mandó dos veces'; end if;
  if not public.tocar_robot(f3, '{"t":"toca","x":10,"y":20}') or public.tocar_robot(f3, '{"t":"otra"}') then raise exception 'FALLA: toque'; end if;
  reset role;
  j := public.mirar_robot(f3, null, null, null); if jsonb_array_length(j) <> 1 or (j->0->>'x') <> '10' then raise exception 'FALLA: no llegó el toque'; end if;
  if public.mirar_robot(f3, null, null, null) <> '[]' then raise exception 'FALLA: toque repetido'; end if;
  update public.facturas_robot set estado = 'lista' where id = f3; if public.mirar_robot(f3, 'IMG', 1, 1) is not null then raise exception 'FALLA: siguió después de terminar'; end if;
  -- la memoria: suma, y olvida si falla dos veces seguidas
  perform public.aprender_robot('x.mx', true, null, '["https://x.mx/f"]', '{"#a":"folio"}', null); perform public.aprender_robot('x.mx', true, null, null, '{"#b":"total"}', null);
  select * into t from public.robot_memoria where sitio = 'x.mx'; if t.bien <> 2 or t.mapa <> '{"#a":"folio","#b":"total"}' or t.camino->>0 <> 'https://x.mx/f' then raise exception 'FALLA: memoria %', t; end if;
  perform public.aprender_robot('x.mx', false, 'atorado', null, null, null); select * into t from public.robot_memoria where sitio = 'x.mx'; if t.mapa = '{}' then raise exception 'FALLA: olvidó pronto'; end if;
  perform public.aprender_robot('x.mx', false, 'atorado', null, null, null); select * into t from public.robot_memoria where sitio = 'x.mx'; if t.mapa <> '{}' or t.camino <> '[]' then raise exception 'FALLA: no olvidó'; end if;
  delete from auth.users where id = a; select count(*) into n from public.facturas_robot where user_id = a; if n <> 0 then raise exception 'FALLA: quedaron'; end if;
  raise exception 'todo bien';
end $$;
