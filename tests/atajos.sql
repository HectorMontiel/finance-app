-- Atajos ya firmados: se asigna uno por persona y sin dueño no sirve. Todo se deshace al final.
-- python supabase/supa.py sql "$(cat tests/atajos.sql)"   → «todo bien»
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); ka text := repeat('a1', 32); kb text := repeat('b2', 32); c1 text := repeat('c3', 32); c2 text := repeat('d4', 32); r text;
begin
  insert into auth.users (id, email) values (a, a || '@ejemplo.invalid'), (b, b || '@ejemplo.invalid');
  insert into public.enlaces (user_id, clave) values (a, ka), (b, kb);
  insert into public.atajos_listos (clave, tipo, version, archivo, creado) values (c1, 'nuevo', 9999, 'uno', '2020-01-01'), (c2, 'nuevo', 9999, 'dos', '2020-01-02');
  if public.dueno_enlace(c1) is not null then raise exception 'FALLA: sin dueño no debe servir'; end if;
  if public.tomar_atajo(repeat('0', 64), 'nuevo', 9999) is not null then raise exception 'FALLA: enlace desconocido'; end if;
  if public.tomar_atajo(ka, 'nuevo', 9999) <> 'uno' or public.tomar_atajo(ka, 'nuevo', 9999) <> 'uno' then raise exception 'FALLA: debe ser siempre el mismo'; end if;
  if public.tomar_atajo(kb, 'nuevo', 9999) <> 'dos' then raise exception 'FALLA: cada quien el suyo'; end if;
  if public.dueno_enlace(c1) <> a or public.dueno_enlace(c2) <> b or public.dueno_enlace(ka) <> a then raise exception 'FALLA: dueño'; end if;
  if public.tomar_atajo(ka, 'clasico', 9999) is not null then raise exception 'FALLA: ya no había'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.crear_enlace(true);
  if public.dueno_enlace(c1) is not null or public.dueno_enlace(ka) is not null then raise exception 'FALLA: al renovar mueren los anteriores'; end if;
  if has_table_privilege('authenticated', 'public.atajos_listos', 'select') or has_function_privilege('authenticated', 'public.tomar_atajo(text,text,int)', 'execute') then raise exception 'FALLA: permisos'; end if;
  raise exception 'todo bien';
end $$;
