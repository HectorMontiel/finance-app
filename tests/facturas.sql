-- Permisos de las facturas. Termina en «todo bien» y no deja nada (la excepción deshace todo).
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); fa uuid; n int; ok boolean;
begin
  insert into auth.users (id, instance_id, aud, role, email) select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p' || u || '@example.com' from unnest(array[a, b]) u;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.facturas (estado, comercio, f, total, uuid, xml) values ('lista', 'TIENDA NUBE', current_date, 116, '0AA1BB2C-1111-2222-3333-444455556666', '<x/>') returning id into fa;
  -- la misma factura no entra dos veces
  insert into public.facturas (estado, uuid) values ('lista', '0AA1BB2C-1111-2222-3333-444455556666') on conflict (user_id, uuid) do nothing;
  select count(*) into n from public.facturas; if n <> 1 then raise exception 'FALLA repetida: %', n; end if;
  -- no se puede guardar a nombre de otra persona
  ok := false; begin insert into public.facturas (user_id, estado) values (b, 'por'); exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: A escribió en B'; end if;
  -- B no la ve, no la cambia y no la borra
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.facturas; if n <> 0 then raise exception 'FALLA: B ve %', n; end if;
  update public.facturas set total = 1 where id = fa; get diagnostics n = row_count; if n <> 0 then raise exception 'FALLA: B cambió'; end if;
  delete from public.facturas where id = fa; get diagnostics n = row_count; if n <> 0 then raise exception 'FALLA: B borró'; end if;
  -- pero sí puede tener la misma factura en su cuenta
  insert into public.facturas (estado, uuid) values ('lista', '0AA1BB2C-1111-2222-3333-444455556666');
  -- sin entrar no se ve nada
  set local role anon; ok := false; begin perform 1 from public.facturas; exception when insufficient_privilege then ok := true; end; if not ok then raise exception 'FALLA: anónimo leyó'; end if;
  -- al borrar la cuenta se van sus facturas
  reset role; delete from auth.users where id = a; select count(*) into n from public.facturas where user_id = a; if n <> 0 then raise exception 'FALLA: quedaron %', n; end if;
  raise exception 'todo bien';
end $$;
