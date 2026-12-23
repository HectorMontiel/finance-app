-- Permisos y cuentas de los grupos. Termina en «todo bien» y no deja nada (la excepción deshace todo).
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); g uuid; cod text; ma uuid; mb uuid; n int; ok boolean;
begin
  insert into auth.users (id, instance_id, aud, role, email) select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p' || u || '@example.com' from unnest(array[a, b, c]) u;
  insert into public.diccionario (clave, cat, fuente) values ('C:ZZPRUEBA', 'super', 'regla');
  insert into public.movimientos (user_id, id, f, m, tipo, c, clave) values (a, 'zz1', current_date, 100, 'compra', 'ZZPRUEBA', 'C:ZZPRUEBA');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.diccionario; if n <> 1 then raise exception 'FALLA diccionario de A: %', n; end if;
  g := public.grupo_crear('Casa', 'Ana', array['Beto']);
  select codigo into cod from public.grupos where id = g;
  select id into ma from public.grupo_miembros where grupo_id = g and nombre = 'Ana';
  select id into mb from public.grupo_miembros where grupo_id = g and nombre = 'Beto';
  perform public.grupo_anotar(g, 'gasto', ma, current_date, 100, 'Súper', jsonb_build_object(ma, 50, mb, 50), 'zz1');
  ok := false; begin perform public.grupo_anotar(g, 'gasto', ma, current_date, 100, 'Mal', jsonb_build_object(ma, 50, mb, 40)); exception when others then ok := true; end;
  if not ok then raise exception 'FALLA: aceptó partes que no suman'; end if;
  ok := false; begin insert into public.grupo_gastos (grupo_id, tipo, pagado_por, f, monto, concepto, partes) values (g, 'gasto', ma, current_date, 1, 'x', '{}'); exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FALLA: escribió directo'; end if;
  -- C no ve ni toca nada
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select (select count(*) from public.grupos) + (select count(*) from public.grupo_miembros) + (select count(*) from public.grupo_gastos) + (select count(*) from public.diccionario) into n;
  if n <> 0 then raise exception 'FALLA: un extraño ve %', n; end if;
  ok := false; begin perform public.grupo_anotar(g, 'gasto', ma, current_date, 1, 'x', jsonb_build_object(ma, 1)); exception when others then ok := true; end;
  if not ok then raise exception 'FALLA: un extraño anotó'; end if;
  ok := false; begin perform public.grupo_salir(g); exception when others then ok := true; end; if not ok then raise exception 'FALLA salir ajeno'; end if;
  -- B entra con la invitación, toma su lugar y ve el gasto
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  if (public.grupo_ver(cod)->'libres'->0->>'nombre') <> 'Beto' then raise exception 'FALLA ver'; end if;
  perform public.grupo_unirse(cod, 'Beto', mb);
  select count(*) into n from public.grupo_gastos where grupo_id = g; if n <> 1 then raise exception 'FALLA B no ve'; end if;
  select count(*) into n from public.movimientos; if n <> 0 then raise exception 'FALLA: B ve movimientos de A'; end if;
  -- A borra su cuenta: la historia queda, su nombre no
  reset role;
  delete from auth.users where id = a;
  select count(*) into n from public.grupo_gastos where grupo_id = g; if n <> 1 then raise exception 'FALLA: se perdió la historia de B'; end if;
  if (select nombre from public.grupo_miembros where id = ma) <> 'Ya no está' then raise exception 'FALLA: quedó el nombre'; end if;
  raise exception 'todo bien';
end $$;
