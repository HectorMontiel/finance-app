-- Mis Finanzas — esquema multiusuario (proyecto Supabase mis-finanzas).
-- Cada persona sólo ve lo suyo (RLS). Tokens y correos procesados: sólo el servidor.

create table if not exists public.perfiles (
  user_id uuid primary key references auth.users on delete cascade,
  email text unique,
  nombre text,
  ajustes jsonb not null default '{}'::jsonb,
  gmail_conectado boolean not null default false,
  sync_estado text,
  sync_pendientes int not null default 0,
  ultima_sync timestamptz,
  creado timestamptz not null default now()
);

create table if not exists public.tokens (
  user_id uuid primary key references auth.users on delete cascade,
  refresh_cifrado text not null,
  actualizado timestamptz not null default now()
);

create table if not exists public.movimientos (
  user_id uuid not null references auth.users on delete cascade,
  id text not null,              -- id del correo de Gmail (o «m…» si es a mano)
  f date not null,
  h text,
  m numeric(12,2) not null,
  tipo text not null,            -- compra | transferencia | deposito | retiro
  c text not null,               -- comercio / destino / origen tal cual
  tj text,                       -- terminación de tarjeta o cuenta
  clave text not null,           -- comercio normalizado (llave del diccionario)
  cat_auto text,
  fmt text,
  extra jsonb,
  dup text[],
  creado timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists movimientos_user_f on public.movimientos (user_id, f desc);

create table if not exists public.correos (
  user_id uuid not null references auth.users on delete cascade,
  msg_id text not null,
  estado text not null,          -- ok | dup | no
  primary key (user_id, msg_id)
);

-- Diccionario compartido: comercio normalizado → categoría (reglas o IA). Lo leen todos.
create table if not exists public.diccionario (
  clave text primary key,
  cat text not null,
  fuente text not null,          -- regla | ia
  ejemplo text,
  usos int not null default 1,
  creado timestamptz not null default now()
);

alter table public.perfiles   enable row level security;
alter table public.tokens     enable row level security;
alter table public.movimientos enable row level security;
alter table public.correos    enable row level security;
alter table public.diccionario enable row level security;

drop policy if exists "perfil propio" on public.perfiles;
create policy "perfil propio" on public.perfiles for select to authenticated using (user_id = auth.uid());
drop policy if exists "perfil propio editar" on public.perfiles;
create policy "perfil propio editar" on public.perfiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "movimientos propios" on public.movimientos;
create policy "movimientos propios" on public.movimientos for select to authenticated using (user_id = auth.uid());

drop policy if exists "diccionario legible" on public.diccionario;
create policy "diccionario legible" on public.diccionario for select to authenticated using (true);

-- Nadie anónimo toca nada; los usuarios no pueden cambiar campos del sistema de su perfil.
revoke all on all tables in schema public from anon;
revoke update on public.perfiles from authenticated;
grant update (ajustes, nombre) on public.perfiles to authenticated;
revoke all on public.tokens, public.correos from authenticated;

-- v2: se lista todo el correo hasta terminar el historial; luego sólo lo reciente.
alter table public.perfiles add column if not exists historial_completo boolean not null default false;

-- v3: el diccionario guarda más detalle para análisis y para saber quién clasificó.
alter table public.diccionario add column if not exists sub text;           -- subcategoría (p. ej. «bar», «gasolina»)
alter table public.diccionario add column if not exists esencial boolean;   -- necesario (true) o gusto (false)
alter table public.diccionario add column if not exists nombre text;        -- nombre limpio del comercio
alter table public.diccionario add column if not exists confianza real;     -- 0..1 según la IA
alter table public.diccionario add column if not exists ia boolean not null default false; -- ya lo vio la IA
alter table public.diccionario add column if not exists intentos int not null default 0;

-- v4: Gemini se reserva para SharPicks. Tope diario de llamadas y registro de uso.
create table if not exists public.ia_uso (
  dia date primary key,
  llamadas int not null default 0,
  comercios int not null default 0
);
alter table public.ia_uso enable row level security;
revoke all on public.ia_uso from anon, authenticated;
alter table public.perfiles add column if not exists ia_inicial boolean not null default false;

-- v5: «pase» para entrar desde la app instalada en iPhone (Google se abre en otra ventana).
create table if not exists public.pareos (
  id text primary key,          -- número al azar que sólo conoce la app que pidió entrar
  token_hash text not null,
  creado timestamptz not null default now()
);
alter table public.pareos enable row level security;
revoke all on public.pareos from anon, authenticated;

-- Preguntas al asesor de tarjetas por día (para no agotar la cuota gratuita)
create table if not exists public.asesor_uso (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null default current_date,
  n int not null default 0,
  primary key (user_id, dia)
);
alter table public.asesor_uso enable row level security;
revoke all on public.asesor_uso from anon, authenticated;
create or replace function public.contar_asesor(uid uuid) returns int
language sql security definer set search_path = '' as $$
  insert into public.asesor_uso as a (user_id, n) values (uid, 1)
  on conflict (user_id, dia) do update set n = a.n + 1 returning n;
$$;
revoke all on function public.contar_asesor(uuid) from public, anon, authenticated;
grant execute on function public.contar_asesor(uuid) to service_role;

-- v13: pagos que manda el iPhone (Apple Pay y notificaciones) y otros bancos, sin duplicar.
-- El enlace de cada persona sólo sirve para AGREGAR pagos: no deja leer nada.
create table if not exists public.enlaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  clave text not null unique,
  creado timestamptz not null default now(),
  ultimo timestamptz
);
alter table public.enlaces enable row level security;
revoke all on public.enlaces from anon, authenticated;
grant select on public.enlaces to authenticated;
drop policy if exists "enlace propio" on public.enlaces;
create policy "enlace propio" on public.enlaces for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.crear_enlace(renovar boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare k text; nueva text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  insert into public.enlaces as e (user_id, clave) values (auth.uid(), nueva)
    on conflict (user_id) do update set clave = case when renovar then excluded.clave else e.clave end
    returning clave into k;
  return k;
end $$;
revoke all on function public.crear_enlace(boolean) from public, anon;
grant execute on function public.crear_enlace(boolean) to authenticated;

-- Bitácora corta de lo que llegó del teléfono. El texto sólo se guarda si no se entendió.
create table if not exists public.avisos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  creado timestamptz not null default now(),
  via text not null,             -- apple_pay | wallet | santander | bbva | banamex | banco
  resultado text not null,       -- nuevo | junto | repetido | prueba | ignorado | rechazado | sin_entender
  mov_id text,
  texto text
);
create index if not exists avisos_user on public.avisos (user_id, creado desc);
alter table public.avisos enable row level security;
revoke all on public.avisos from anon, authenticated;
grant select on public.avisos to authenticated;
drop policy if exists "avisos propios" on public.avisos;
create policy "avisos propios" on public.avisos for select to authenticated using (user_id = (select auth.uid()));

-- Tarjetas de otros bancos que mencionan sus correos: {"3579": {"banco":"bbva","tipo":"credito","n":"Azul"}}
alter table public.perfiles add column if not exists tarjetas_banco jsonb not null default '{}'::jsonb;

/* Guarda un movimiento o lo une con el mismo pago que ya llegó por otra vía.
   Vías (extra.fuentes): W Apple Pay al pagar, V notificación de Wallet, N notificación del banco, C correo.
   Cada vía avisa una vez por pago: dos avisos de la MISMA vía son dos pagos; de vías distintas, con el
   mismo monto, casi a la misma hora y con tarjeta compatible, son uno. El candado evita que dos avisos
   simultáneos se guarden dos veces. */
create or replace function public.guardar_movimiento(uid uuid, x jsonb, fuente text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q public.movimientos%rowtype;
  ex jsonb := coalesce(nullif(x->'extra', 'null'::jsonb), '{}'::jsonb);
  cartera text := ex->>'cartera';
  xtj text := nullif(x->>'tj', '');
  xbanco text := coalesce(ex->>'banco', case when fuente = 'C' then 'santander' end);
  xf date := (x->>'f')::date;
  xh text := nullif(x->>'h', '');
  resuelta text; supuesta text; nex jsonb; ntj text;
begin
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 13));
  if fuente = 'C' and exists (select 1 from public.movimientos where user_id = uid and (id = x->>'id' or extra->>'correo' = x->>'id')) then
    return jsonb_build_object('estado', 'repetido', 'id', x->>'id');
  end if;

  -- Wallet da el nombre de la tarjeta, no su terminación: lo que tú dijiste o lo ya aprendido.
  if cartera is not null and (xtj is null or xtj !~ '^\d{3,4}$') then
    select min(m.tj) into resuelta from public.movimientos m
      where m.user_id = uid and m.extra->>'cartera' = cartera and m.tj ~ '^\d{3,4}$' and not m.extra ? 'sup'
      having count(distinct m.tj) = 1;
    xtj := coalesce(resuelta, substring(cartera from '(\d{4})\s*$'));
    -- Aún no se sabe: se supone por el banco y lo que más usas. «sup» marca que es suposición:
    -- nunca impide unir avisos y se corrige sola cuando el banco dice la terminación.
    if xtj is null and xbanco = 'santander' and cartera !~* 'd[eé]bito|n[oó]mina' then
      select t.tj into supuesta from (
        select m.tj, count(*)::numeric / sum(count(*)) over () parte from public.movimientos m
        where m.user_id = uid and m.tipo = 'compra' and m.tj ~ '^\d{4}$' and m.f > current_date - 180 and coalesce(m.extra->>'banco', 'santander') = 'santander'
        group by m.tj) t where t.parte >= 0.8;
    elsif xtj is null and xbanco is not null then
      select min(t.key) into supuesta from public.perfiles p, jsonb_each(p.tarjetas_banco) t
        where p.user_id = uid and t.value->>'banco' = xbanco
          and (t.value->>'tipo' = 'debito') = (cartera ~* 'd[eé]bito|n[oó]mina|cuenta') having count(*) = 1;
    end if;
  end if;

  -- La notificación no siempre dice el banco, pero la terminación sí lo delata.
  if xbanco is null and xtj ~ '^\d{3,4}$' then
    select min(t.value->>'banco') into xbanco from public.perfiles p, jsonb_each(p.tarjetas_banco) t where p.user_id = uid and right(t.key, 3) = right(xtj, 3);
    if xbanco is not null then ex := ex || jsonb_build_object('banco', xbanco); end if;
  end if;

  -- El atajo a veces se dispara dos veces por el mismo pago
  if fuente <> 'C' then
    select * into q from public.movimientos m where m.user_id = uid and m.tipo = x->>'tipo' and m.m = (x->>'m')::numeric
      and position(fuente in coalesce(m.extra->>'fuentes', 'C')) > 0 and (m.clave = x->>'clave' or fuente <> 'W')
      and (m.extra->>('t' || fuente))::numeric > extract(epoch from now()) - 90
      and (m.tj is not distinct from xtj or m.tj !~ '^\d{3,4}$' or m.extra ? 'sup' or xtj is null)
      order by m.creado desc limit 1;
    if found then return jsonb_build_object('estado', 'repetido', 'id', q.id); end if;
  end if;

  select m.* into q from public.movimientos m
  where m.user_id = uid and m.f between xf - 1 and xf + 1 and m.tipo = x->>'tipo' and m.m = (x->>'m')::numeric
    and position(fuente in coalesce(m.extra->>'fuentes', 'C')) = 0
    and case when m.h is null or xh is null then m.f = xf
        else abs(extract(epoch from (m.f + m.h::time) - (xf + xh::time))) <= case when m.clave = x->>'clave' then 10800 else 900 end end
    and (xtj is null or m.tj is null or m.tj !~ '^\d{3,4}$' or coalesce(m.extra ? 'sup', false) or right(m.tj, 3) = right(xtj, 3))
    and (xbanco is null or coalesce(m.extra->>'banco', case when position('C' in coalesce(m.extra->>'fuentes', 'C')) > 0 then 'santander' end, xbanco) = xbanco)
  order by coalesce(right(m.tj, 3) = right(xtj, 3), false) desc, (m.clave = x->>'clave') desc,
    abs(coalesce(extract(epoch from (m.f + m.h::time) - (xf + xh::time)), 0))
  limit 1;

  if not found then
    ex := ex || jsonb_build_object('fuentes', fuente);
    if fuente <> 'C' then ex := ex || jsonb_build_object('t' || fuente, extract(epoch from now())::bigint::text); end if;
    if xtj is null and supuesta is not null then ex := ex || '{"sup":"1"}'::jsonb; end if;
    xtj := coalesce(xtj, supuesta, left(cartera, 24));
    insert into public.movimientos (user_id, id, f, h, m, tipo, c, tj, clave, cat_auto, fmt, extra)
    values (uid, x->>'id', xf, xh, (x->>'m')::numeric, x->>'tipo', x->>'c', xtj, x->>'clave', x->>'cat_auto', x->>'fmt', ex)
    on conflict (user_id, id) do nothing;
    return jsonb_build_object('estado', 'nuevo', 'id', x->>'id');
  end if;

  -- Es el mismo pago. Manda el dato más completo: correo > notificación del banco > Wallet.
  nex := coalesce(q.extra, '{}'::jsonb);
  if xtj ~ '^\d{3,4}$' and (q.tj is null or q.tj !~ '^\d{4}$' or nex ? 'sup') then ntj := xtj; nex := nex - 'sup';
  else ntj := coalesce(q.tj, xtj, supuesta, left(cartera, 24)); end if;
  if fuente = 'C' then
    nex := (nex - 'revisar' - 'montos' - 'texto') || (case when nex ? 'revisar' then ex else ex - 'revisar' - 'montos' - 'texto' end) || jsonb_build_object('correo', x->>'id');
    update public.movimientos set f = xf, h = coalesce(xh, q.h), c = x->>'c', clave = x->>'clave', cat_auto = x->>'cat_auto', fmt = x->>'fmt' where user_id = uid and id = q.id;
  else
    if nex ? 'revisar' and not ex ? 'revisar' then
      nex := nex - 'revisar' - 'montos' - 'texto';
      if q.c = 'COMERCIO SIN NOMBRE' then update public.movimientos set c = x->>'c', clave = x->>'clave', cat_auto = x->>'cat_auto' where user_id = uid and id = q.id; end if;
    end if;
    nex := (ex - 'revisar' - 'montos' - 'texto') || nex || jsonb_build_object('t' || fuente, extract(epoch from now())::bigint::text);
  end if;
  nex := nex || jsonb_build_object('fuentes', coalesce(q.extra->>'fuentes', 'C') || fuente);
  update public.movimientos set tj = ntj, extra = nex where user_id = uid and id = q.id;

  -- Ya se sabe qué tarjeta es ese nombre de Wallet: se corrigen los pagos anteriores.
  cartera := nex->>'cartera';
  if cartera is not null and ntj ~ '^\d{3,4}$' and not nex ? 'sup' and
     (select count(distinct m.tj) from public.movimientos m where m.user_id = uid and m.extra->>'cartera' = cartera and m.tj ~ '^\d{3,4}$' and not m.extra ? 'sup') = 1 then
    update public.movimientos set tj = ntj, extra = extra - 'sup' where user_id = uid and extra->>'cartera' = cartera and (tj !~ '^\d{3,4}$' or extra ? 'sup');
  end if;
  return jsonb_build_object('estado', 'junto', 'id', q.id);
end $$;

/* El banco avisó que un pago NO pasó: se quita el que sólo había dicho Apple Pay. */
create or replace function public.quitar_rechazado(uid uuid, monto numeric, xbanco text) returns text
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 13));
  delete from public.movimientos where user_id = uid and id = (
    select id from public.movimientos m where m.user_id = uid and m.m = monto and m.tipo = 'compra'
      and m.extra->>'fuentes' in ('W', 'V', 'WV', 'VW') and m.creado > now() - interval '15 minutes'
      and coalesce(m.extra->>'banco', xbanco) = xbanco order by m.creado desc limit 1) returning id into k;
  return k;
end $$;

/* Apple Pay también se dispara si el banco rechaza el pago. Si esa tarjeta normalmente avisa y pasó
   día y medio sin aviso del banco, se pide confirmar. */
create or replace function public.revisar_sin_confirmar(uid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.movimientos m set extra = m.extra || '{"revisar":"cobro"}'::jsonb
  where m.user_id = uid and m.extra->>'fuentes' in ('W', 'V', 'WV', 'VW') and not m.extra ? 'revisar'
    and m.creado < now() - interval '36 hours' and m.creado > now() - interval '10 days'
    and exists (select 1 from public.movimientos o where o.user_id = uid and o.tj = m.tj and o.tipo = 'compra' and o.f > current_date - 30
      and coalesce(o.extra->>'fuentes', 'C') ~ '[CN]');
$$;
revoke all on function public.guardar_movimiento(uuid, jsonb, text), public.quitar_rechazado(uuid, numeric, text), public.revisar_sin_confirmar(uuid) from public, anon, authenticated;
grant execute on function public.guardar_movimiento(uuid, jsonb, text), public.quitar_rechazado(uuid, numeric, text), public.revisar_sin_confirmar(uuid) to service_role;
