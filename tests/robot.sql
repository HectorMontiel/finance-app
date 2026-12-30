-- Permisos y fila del robot de facturas. Termina en «todo bien» y no deja nada (la excepción deshace todo).
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); f1 uuid; f2 uuid; n int; ok boolean; t record;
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
  update public.facturas_robot set tomado = now() - interval '20 minutes' where id = f1;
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
  reset role; delete from auth.users where id = a; select count(*) into n from public.facturas_robot where user_id = a; if n <> 0 then raise exception 'FALLA: quedaron'; end if;
  raise exception 'todo bien';
end $$;
