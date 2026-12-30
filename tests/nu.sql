-- Nu avisa dos veces el mismo pago con nombres distintos: debe quedar uno, en la tarjeta Nu. Se deshace al final.
do $$
declare u uuid := gen_random_uuid(); a jsonb; b jsonb; n int; t text;
begin
  insert into auth.users (id, email) values (u, u || '@ejemplo.invalid');
  insert into public.perfiles (user_id, email) values (u, u || '@ejemplo.invalid') on conflict do nothing;
  update public.perfiles set tarjetas_banco = '{"NU":{"banco":"nu","tipo":"credito"},"NUDEB":{"banco":"nu","tipo":"debito"}}' where user_id = u;
  a := public.guardar_movimiento(u, '{"id":"n1","f":"2026-12-30","h":"13:10","m":50,"tipo":"compra","c":"SC*TIENDA","clave":"C:TIENDA","cat_auto":"otros","fmt":"V","extra":{"cartera":"Nu","banco":"nu"}}', 'V');
  b := public.guardar_movimiento(u, '{"id":"n2","f":"2026-12-30","h":"13:10","m":50,"tipo":"compra","c":"PAYMNTZ*OPERADORAX","clave":"C:OPERADORAX","cat_auto":"otros","fmt":"N","extra":{"cartera":"Nu","banco":"nu"}}', 'N');
  select count(*), min(tj) into n, t from public.movimientos where user_id = u;
  if a->>'estado' <> 'nuevo' or b->>'estado' <> 'junto' or n <> 1 or t <> 'NU' then raise exception 'FALLA % % % %', a, b, n, t; end if;
  -- El banco avisa primero con un nombre que no dice nada: gana el de Wallet y se guarda el otro.
  a := public.guardar_movimiento(u, '{"id":"p1","f":"2026-12-30","h":"16:10","m":60,"tipo":"compra","c":"PAYMNTZ*OPERADORAX","clave":"C:OPERADORAX-PRUEBA","cat_auto":"otros","fmt":"N","extra":{"cartera":"Nu","banco":"nu"}}', 'N');
  b := public.guardar_movimiento(u, '{"id":"p2","f":"2026-12-30","h":"16:10","m":60,"tipo":"compra","c":"SC*APUESTAX","clave":"C:APUESTAX-PRUEBA","cat_auto":"apuestas","fmt":"V","extra":{"cartera":"Nu","banco":"nu"}}', 'V');
  if b->>'estado' <> 'junto' or not exists (select 1 from public.movimientos where user_id = u and id = 'p1' and c = 'SC*APUESTAX' and cat_auto = 'apuestas' and extra->>'otro' = 'PAYMNTZ*OPERADORAX' and extra->>'fuentes' = 'NV') then raise exception 'FALLA nombre %', (select to_jsonb(m) from public.movimientos m where user_id = u and id = 'p1'); end if;
  -- Y si luego llega el correo con el nombre que no dice nada, no lo pisa.
  perform public.guardar_movimiento(u, '{"id":"p3","f":"2026-12-30","h":"16:11","m":60,"tipo":"compra","c":"OPERADORAX SA","clave":"C:OPERADORAX SA-PRUEBA","cat_auto":"otros","fmt":"A","extra":{"banco":"nu"}}', 'C');
  if not exists (select 1 from public.movimientos where user_id = u and id = 'p1' and c = 'SC*APUESTAX' and extra->>'fuentes' = 'NVC') then raise exception 'FALLA correo %', (select to_jsonb(m) from public.movimientos m where user_id = u and id = 'p1'); end if;
  -- Cualquier otro banco: sin darlo de alta, la tarjeta toma el nombre que tiene en Wallet y no se repite.
  a := public.guardar_movimiento(u, '{"id":"h1","f":"2026-12-30","h":"14:10","m":80,"tipo":"compra","c":"TIENDA","clave":"C:TIENDA","cat_auto":"otros","fmt":"V","extra":{"cartera":"HSBC Zero","banco":"hsbc"}}', 'V');
  b := public.guardar_movimiento(u, '{"id":"h2","f":"2026-12-30","h":"14:11","m":80,"tipo":"compra","c":"LA TIENDA SA","clave":"C:LA TIENDA","cat_auto":"otros","fmt":"N","extra":{"banco":"hsbc"}}', 'N');
  select count(*), min(tj) into n, t from public.movimientos where user_id = u and m = 80;
  if a->>'estado' <> 'nuevo' or b->>'estado' <> 'junto' or n <> 1 or t <> 'HSBC Zero' then raise exception 'FALLA otro banco % % % %', a, b, n, t; end if;
  raise exception 'todo bien';
end $$;
