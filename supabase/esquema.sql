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
-- Créditos (auto, casa, personales…) vistos en el correo. Vacío = todavía no se buscan.
alter table public.perfiles add column if not exists creditos jsonb;
-- Línea de crédito que avisó el banco: [{"banco":"nu","num":"1234","m":15000,"f":"2026-04-01"}]
alter table public.perfiles add column if not exists lineas jsonb not null default '[]'::jsonb;

/* Qué tan útil es el nombre de un comercio: manda el que ya se sabe qué es. */
create or replace function public.peso_nombre(c text, xclave text, cat text, fuente text) returns int
language sql stable security definer set search_path = '' as $$
  select case when c is null or c = 'COMERCIO SIN NOMBRE' then -1 else
    case when coalesce((select d.cat from public.diccionario d where d.clave = xclave), cat, 'otros') <> 'otros' then 4 else 0 end
    + case fuente when 'C' then 2 when 'N' then 0 else 1 end end;
$$;
revoke all on function public.peso_nombre(text, text, text, text) from public, anon, authenticated;

/* ¿Dos nombres son el mismo lugar? «MERCADOPAGO *AMOKAFE» y «AMOKAFÉ, QUERÉTARO, QRO» sí.
   Sólo se usa cuando monto y tarjeta ya coinciden. Se ignoran la ciudad, la pasarela y las palabras de relleno. */
create or replace function public.palabras_comercio(c text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(p), '{}') from regexp_split_to_table(
    translate(upper(split_part(coalesce(c, ''), ',', 1)), 'ÁÉÍÓÚÜÑÀÈÌÒÙ', 'AEIOUUNAEIOU'), '[^A-Z0-9]+') p
  where length(p) >= 4 and p !~ '^\d+$' and p <> all ('{MERCADOPAGO,MERPAGO,MERCADO,PAGO,PAGOS,PAYPAL,CLIP,CLIPMX,PAYU,OPENPAY,CONEKTA,ZETTLE,STRIPE,PAYMNTZ,BZPAY,SYSPAGO,REST,RESTAURANTE,SUCURSAL,TIENDA,TIENDAS,SERVICIO,SERVICIOS,COMERCIAL,COMERCIO,NOMBRE,OPERADORA,GRUPO,MEXICO,MEXICANA,SAPI,CENTRO,PLAZA,QUERETARO,LEON,GUADALAJARA,MONTERREY,PUEBLA,CDMX,TARJETA,CREDITO,DEBITO,FARMACIA,FARMACIAS,GASOLINERA,HOTEL,SUPER}'::text[]);
$$;
create or replace function public.mismo_lugar(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select exists (select 1 from unnest(public.palabras_comercio(a)) x, unnest(public.palabras_comercio(b)) y
      where x = y or (least(length(x), length(y)) >= 5 and (starts_with(x, y) or starts_with(y, x))))
    or (select length(least(j, k)) > 0 and least(length(j), length(k)) >= 6 and (position(j in k) > 0 or position(k in j) > 0)
        from (select array_to_string(public.palabras_comercio(a), '') j, array_to_string(public.palabras_comercio(b), '') k) z);
$$;
revoke all on function public.palabras_comercio(text), public.mismo_lugar(text, text) from public, anon, authenticated;

/* Guarda un movimiento o lo une con el mismo pago que ya llegó por otra vía.
   Vías (extra.fuentes): W Apple Pay al pagar, V notificación de Wallet, N notificación del banco, C correo.
   Cada vía avisa una vez por pago: dos avisos de la MISMA vía son dos pagos; de vías distintas, con el
   mismo monto, casi a la misma hora y con tarjeta compatible, son uno. El candado evita que dos avisos
   simultáneos se guarden dos veces.
   Wallet a veces avisa HORAS después y con otro nombre: si es la misma tarjeta y el mismo lugar se une hasta
   24 h después. Si el nombre no lo aclara, se guarda con revisar = 'doble': la app NO lo suma y pregunta.
   En cuanto el banco avisa de ese pago, la duda se quita sola. */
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
  resuelta text; supuesta text; nex jsonb; ntj text; gana boolean; otro text; duda text; mismo text;
begin
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 13));
  if fuente = 'C' and exists (select 1 from public.movimientos where user_id = uid and (id = x->>'id' or extra->>'correo' = x->>'id')) then
    return jsonb_build_object('estado', 'repetido', 'id', x->>'id');
  end if;

  -- La huella manda: mismo folio, rastreo o segundo exacto = el mismo cobro; folios distintos = dos cobros.
  if ex ?| array['aut', 'ras'] then
    select m.id, coalesce(m.extra->>'fuentes', 'C') into mismo, otro from public.movimientos m
      where m.user_id = uid and m.m = (x->>'m')::numeric and m.tipo = x->>'tipo' and m.f between xf - 5 and xf + 5
        and (m.extra->>'aut' = ex->>'aut' or m.extra->>'ras' = ex->>'ras') order by abs(m.f - xf) limit 1;
    if mismo is not null and position(fuente in otro) > 0 then return jsonb_build_object('estado', 'repetido', 'id', mismo); end if;
  end if;
  if fuente = 'C' and ex ? 'seg' and mismo is null then
    select m.id into otro from public.movimientos m where m.user_id = uid and m.f = xf and m.h = xh and m.extra->>'seg' = ex->>'seg'
      and m.m = (x->>'m')::numeric and m.tipo = x->>'tipo' and m.c = x->>'c' and m.tj is not distinct from xtj and m.fmt = x->>'fmt'
      and position('C' in coalesce(m.extra->>'fuentes', 'C')) > 0 and coalesce(m.extra->>'aut', '') = coalesce(ex->>'aut', '') limit 1;
    if found then return jsonb_build_object('estado', 'repetido', 'id', otro); end if;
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
      and coalesce(m.extra->>'aut', ex->>'aut', '') = coalesce(ex->>'aut', m.extra->>'aut', '')
      and (m.tj is not distinct from xtj or m.tj !~ '^\d{3,4}$' or m.extra ? 'sup' or xtj is null)
      order by m.creado desc limit 1;
    if found then return jsonb_build_object('estado', 'repetido', 'id', q.id); end if;
  end if;

  if mismo is not null then select m.* into q from public.movimientos m where m.user_id = uid and m.id = mismo;
  else select m.* into q from public.movimientos m
  where m.user_id = uid and coalesce(m.extra->>'aut', ex->>'aut', '') = coalesce(ex->>'aut', m.extra->>'aut', '') and m.f between xf - 1 and xf + 3 and m.tipo = x->>'tipo' and m.m = (x->>'m')::numeric
    and position(fuente in coalesce(m.extra->>'fuentes', 'C')) = 0
    and case when m.h is null or xh is null then m.f = xf or (m.fmt = 'X' and m.f - xf between 0 and 3) -- el estado de cuenta trae la fecha de cargo
        -- Aviso atrasado de Wallet, o el correo de un pago que Wallet avisó tarde
        when (right(m.tj, 3) = right(coalesce(xtj, supuesta), 3) or m.extra->>'banco' = xbanco)
          and (public.mismo_lugar(m.c, x->>'c') or public.mismo_lugar(m.extra->>'otro', x->>'c'))
          and ((fuente in ('W', 'V') and (xf + xh::time) - (m.f + m.h::time) between interval '0' and interval '24 hours')
            or (fuente = 'C' and m.extra->>'fuentes' ~ '^[WV]+$' and (m.f + m.h::time) - (xf + xh::time) between interval '0' and interval '24 hours')) then true
        else abs(extract(epoch from (m.f + m.h::time) - (xf + xh::time))) <= case when m.clave = x->>'clave' then 10800 else 900 end end
    and (xtj is null or m.tj is null or m.tj !~ '^\d{3,4}$' or coalesce(m.extra ? 'sup', false) or right(m.tj, 3) = right(xtj, 3))
    and (xbanco is null or coalesce(m.extra->>'banco', case when position('C' in coalesce(m.extra->>'fuentes', 'C')) > 0 then 'santander' end, xbanco) = xbanco)
  order by coalesce(right(m.tj, 3) = right(xtj, 3), false) desc, (m.clave = x->>'clave') desc,
    abs(coalesce(extract(epoch from (m.f + m.h::time) - (xf + xh::time)), 0))
  limit 1;
  end if;

  if q.id is null then
    ex := ex || jsonb_build_object('fuentes', fuente);
    if fuente <> 'C' then ex := ex || jsonb_build_object('t' || fuente, extract(epoch from now())::bigint::text); end if;
    if xtj is null and supuesta is not null then ex := ex || '{"sup":"1"}'::jsonb; end if;
    xtj := coalesce(xtj, supuesta, left(cartera, 24));
    -- Sólo lo dijo Wallet y hay un cobro igual que el banco ya avisó: puede ser el mismo.
    if fuente in ('W', 'V') and xh is not null then
      select m.id into duda from public.movimientos m
      where m.user_id = uid and m.f between xf - 3 and xf and m.h is not null and m.tipo = x->>'tipo' and m.m = (x->>'m')::numeric
        and coalesce(m.extra->>'fuentes', 'C') ~ '[CN]'
        and (right(m.tj, 3) = right(xtj, 3) or (m.tj !~ '^\d{3,4}$' and m.extra->>'banco' = xbanco))
        and (xf + xh::time) - (m.f + m.h::time) between interval '0' and
          case when public.mismo_lugar(m.c, x->>'c') or public.mismo_lugar(m.extra->>'otro', x->>'c') then interval '72 hours' else interval '24 hours' end
      order by m.f desc, m.h desc limit 1;
      if duda is not null then ex := (ex - 'montos' - 'texto') || jsonb_build_object('revisar', 'doble', 'doble', duda); end if;
    end if;
    insert into public.movimientos (user_id, id, f, h, m, tipo, c, tj, clave, cat_auto, fmt, extra)
    values (uid, x->>'id', xf, xh, (x->>'m')::numeric, x->>'tipo', x->>'c', xtj, x->>'clave', x->>'cat_auto', x->>'fmt', ex)
    on conflict (user_id, id) do nothing;
    -- Al revés: Wallet avisó tarde y el correo se leyó después.
    if fuente = 'C' and xh is not null then
      update public.movimientos m set extra = m.extra || jsonb_build_object('revisar', 'doble', 'doble', x->>'id')
      where m.user_id = uid and m.id = (select o.id from public.movimientos o
        where o.user_id = uid and o.id <> x->>'id' and o.f between xf and xf + 1 and o.h is not null and o.tipo = x->>'tipo' and o.m = (x->>'m')::numeric
          and o.extra->>'fuentes' ~ '^[WV]+$' and not o.extra ? 'revisar' and right(o.tj, 3) = right(xtj, 3)
          and (o.f + o.h::time) - (xf + xh::time) between interval '0' and interval '24 hours'
        order by o.f, o.h limit 1);
    end if;
    return jsonb_build_object('estado', 'nuevo', 'id', x->>'id') || case when duda is null then '{}'::jsonb else jsonb_build_object('duda', duda) end;
  end if;

  -- Es el mismo pago. Manda el dato más completo: correo > notificación del banco > Wallet.
  nex := coalesce(q.extra, '{}'::jsonb);
  -- Un mismo pago trae nombres distintos («OPERADORAENTRE» el banco, «NOVIBET» Wallet): gana el que dice qué
  -- compraste, o sea el que ya tiene categoría; si empatan, correo > Wallet > notificación. El otro se guarda.
  gana := public.peso_nombre(x->>'c', x->>'clave', x->>'cat_auto', fuente)
        > public.peso_nombre(q.c, q.clave, q.cat_auto, case when position('C' in coalesce(q.extra->>'fuentes', 'C')) > 0 then 'C' when q.fmt in ('W', 'V') then 'V' else 'N' end);
  if q.clave <> x->>'clave' then
    otro := case when gana then q.c else x->>'c' end;
    if otro <> 'COMERCIO SIN NOMBRE' and (gana or not nex ? 'otro') then nex := nex || jsonb_build_object('otro', otro); end if;
  end if;
  if xtj ~ '^\d{3,4}$' and (q.tj is null or q.tj !~ '^\d{4}$' or nex ? 'sup') then ntj := xtj; nex := nex - 'sup';
  else ntj := coalesce(q.tj, xtj, supuesta, left(cartera, 24)); end if;
  if fuente = 'C' then
    nex := (nex - 'revisar' - 'montos' - 'texto') || (case when nex ? 'revisar' then ex else ex - 'revisar' - 'montos' - 'texto' end) || jsonb_build_object('correo', x->>'id');
    update public.movimientos set f = xf, h = coalesce(xh, q.h), fmt = x->>'fmt' where user_id = uid and id = q.id;
  else
    if nex ? 'revisar' and not ex ? 'revisar' and (nex->>'revisar' <> 'doble' or fuente = 'N') then
      nex := nex - 'revisar' - 'montos' - 'texto';
    end if;
    nex := (ex - 'revisar' - 'montos' - 'texto') || nex || jsonb_build_object('t' || fuente, extract(epoch from now())::bigint::text);
  end if;
  if nex->>'revisar' is distinct from 'doble' then nex := nex - 'doble'; end if;
  nex := nex || jsonb_build_object('fuentes', coalesce(q.extra->>'fuentes', 'C') || fuente);
  update public.movimientos set tj = ntj, extra = nex where user_id = uid and id = q.id;
  if gana then
    update public.movimientos set c = x->>'c', clave = x->>'clave', cat_auto = x->>'cat_auto', fmt = x->>'fmt' where user_id = uid and id = q.id;
  end if;

  -- Ya se sabe qué tarjeta es ese nombre de Wallet: se corrigen los pagos anteriores.
  cartera := nex->>'cartera';
  if cartera is not null and ntj ~ '^\d{3,4}$' and not nex ? 'sup' and
     (select count(distinct m.tj) from public.movimientos m where m.user_id = uid and m.extra->>'cartera' = cartera and m.tj ~ '^\d{3,4}$' and not m.extra ? 'sup') = 1 then
    update public.movimientos set tj = ntj, extra = extra - 'sup' where user_id = uid and extra->>'cartera' = cartera and (tj !~ '^\d{3,4}$' or extra ? 'sup');
  end if;
  return jsonb_build_object('estado', 'junto', 'id', q.id, 'nombre', gana);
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

/* ═══ v17: lista para muchos usuarios y gastos compartidos ═══════════════ */
-- Cada quien baja del diccionario sólo los comercios donde ha comprado (rápido y discreto).
create index if not exists movimientos_user_clave on public.movimientos (user_id, clave);
drop policy if exists "diccionario legible" on public.diccionario;
drop policy if exists "diccionario de mis comercios" on public.diccionario;
create policy "diccionario de mis comercios" on public.diccionario for select to authenticated
  using (clave in (select m.clave from public.movimientos m where m.user_id = (select auth.uid())));
revoke all on public.diccionario, public.movimientos from authenticated;
grant select on public.diccionario, public.movimientos to authenticated;
revoke insert, delete, truncate, references, trigger on public.perfiles from authenticated;

-- Compartir gastos (pareja, casa, viaje). Cada integrante tiene su propio id: si borra su cuenta,
-- las cuentas de los demás no cambian y su nombre desaparece.
create table if not exists public.grupos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(nombre) between 1 and 40),
  codigo text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  creado timestamptz not null default now()
);
create table if not exists public.grupo_miembros (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos on delete cascade,
  user_id uuid references auth.users on delete set null,
  nombre text not null check (length(nombre) between 1 and 24),
  unique (grupo_id, user_id)
);
create index if not exists grupo_miembros_user on public.grupo_miembros (user_id);
create table if not exists public.grupo_gastos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos on delete cascade,
  tipo text not null check (tipo in ('gasto', 'pago')),
  pagado_por uuid not null references public.grupo_miembros on delete cascade,
  autor uuid references auth.users on delete set null,
  f date not null,
  monto numeric(12,2) not null check (monto > 0),
  concepto text not null check (length(concepto) between 1 and 60),
  partes jsonb not null,               -- {id de integrante: lo que le toca}; suma = monto
  mov_id text,                         -- movimiento de quien pagó
  creado timestamptz not null default now()
);
create index if not exists grupo_gastos_grupo on public.grupo_gastos (grupo_id, f desc);
create unique index if not exists grupo_gastos_mov on public.grupo_gastos (autor, mov_id) where mov_id is not null;

create or replace function public.mis_grupos() returns setof uuid language sql stable security definer set search_path = '' as $$
  select grupo_id from public.grupo_miembros where user_id = auth.uid() $$;
revoke all on function public.mis_grupos() from public, anon;
grant execute on function public.mis_grupos() to authenticated;

alter table public.grupos enable row level security;
alter table public.grupo_miembros enable row level security;
alter table public.grupo_gastos enable row level security;
revoke all on public.grupos, public.grupo_miembros, public.grupo_gastos from anon, authenticated;
grant select on public.grupos, public.grupo_miembros, public.grupo_gastos to authenticated;
drop policy if exists "mis grupos" on public.grupos;
create policy "mis grupos" on public.grupos for select to authenticated using (id in (select public.mis_grupos()));
drop policy if exists "integrantes de mis grupos" on public.grupo_miembros;
create policy "integrantes de mis grupos" on public.grupo_miembros for select to authenticated using (grupo_id in (select public.mis_grupos()));
drop policy if exists "gastos de mis grupos" on public.grupo_gastos;
create policy "gastos de mis grupos" on public.grupo_gastos for select to authenticated using (grupo_id in (select public.mis_grupos()));

create or replace function public.olvidar_integrante() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.user_id is not null and new.user_id is null then new.nombre := 'Ya no está'; end if;
  return new;
end $$;
revoke all on function public.olvidar_integrante() from public, anon, authenticated;
drop trigger if exists olvidar_integrante on public.grupo_miembros;
create trigger olvidar_integrante before update on public.grupo_miembros for each row execute function public.olvidar_integrante();

create or replace function public.grupo_crear(nombre text, yo text, otros text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid; o text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if (select count(*) from public.mis_grupos()) >= 20 then raise exception 'Ya tienes 20 grupos'; end if;
  if coalesce(array_length(otros, 1), 0) > 15 then raise exception 'Máximo 16 personas'; end if;
  insert into public.grupos (nombre) values (trim(grupo_crear.nombre)) returning id into g;
  insert into public.grupo_miembros (grupo_id, user_id, nombre) values (g, auth.uid(), trim(yo));
  foreach o in array otros loop
    if length(trim(o)) > 0 then insert into public.grupo_miembros (grupo_id, nombre) values (g, trim(o)); end if;
  end loop;
  return g;
end $$;

-- Con el enlace de invitación se ve sólo el nombre del grupo y los lugares libres.
create or replace function public.grupo_ver(cod text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nombre', g.nombre, 'dentro', exists (select 1 from public.grupo_miembros m where m.grupo_id = g.id and m.user_id = auth.uid()),
    'libres', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre)) from public.grupo_miembros m where m.grupo_id = g.id and m.user_id is null and m.nombre <> 'Ya no está'), '[]'))
  from public.grupos g where g.codigo = cod and auth.uid() is not null $$;

create or replace function public.grupo_unirse(cod text, yo text, lugar uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  select id into g from public.grupos where codigo = cod for update;
  if g is null then raise exception 'Esa invitación ya no existe'; end if;
  if exists (select 1 from public.grupo_miembros m where m.grupo_id = g and m.user_id = auth.uid()) then return g; end if;
  if (select count(*) from public.mis_grupos()) >= 20 then raise exception 'Ya tienes 20 grupos'; end if;
  if lugar is not null then
    update public.grupo_miembros m set user_id = auth.uid() where m.id = lugar and m.grupo_id = g and m.user_id is null and m.nombre <> 'Ya no está';
    if not found then raise exception 'Ese lugar ya lo tomó alguien'; end if;
  else
    if (select count(*) from public.grupo_miembros m where m.grupo_id = g) >= 16 then raise exception 'El grupo está lleno'; end if;
    insert into public.grupo_miembros (grupo_id, user_id, nombre) values (g, auth.uid(), trim(yo));
  end if;
  return g;
end $$;

create or replace function public.grupo_anotar(grupo uuid, tipo text, pagador uuid, f date, monto numeric, concepto text, partes jsonb, mov text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r uuid; s numeric := 0; k text; v text;
begin
  if grupo not in (select public.mis_grupos()) then raise exception 'No estás en ese grupo'; end if;
  if not exists (select 1 from public.grupo_miembros m where m.id = pagador and m.grupo_id = grupo) then raise exception 'Falta quién pagó'; end if;
  if jsonb_typeof(partes) <> 'object' then raise exception 'Partes inválidas'; end if;
  for k, v in select * from jsonb_each_text(partes) loop
    if v::numeric < 0 or not exists (select 1 from public.grupo_miembros m where m.id::text = k and m.grupo_id = grupo) then raise exception 'Partes inválidas'; end if;
    s := s + v::numeric;
  end loop;
  if abs(s - monto) > 0.01 then raise exception 'Las partes no suman el total'; end if;
  if (select count(*) from public.grupo_gastos x where x.grupo_id = grupo) >= 5000 then raise exception 'El grupo llegó a su límite'; end if;
  if mov is not null and not exists (select 1 from public.grupo_miembros m where m.id = pagador and m.user_id = auth.uid()) then raise exception 'Ese movimiento no es tuyo'; end if;
  insert into public.grupo_gastos (grupo_id, tipo, pagado_por, autor, f, monto, concepto, partes, mov_id)
    values (grupo, grupo_anotar.tipo, pagador, auth.uid(), grupo_anotar.f, grupo_anotar.monto, trim(grupo_anotar.concepto), grupo_anotar.partes, mov) returning id into r;
  return r;
end $$;

create or replace function public.grupo_quitar(gasto uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.grupo_gastos where id = gasto and grupo_id in (select public.mis_grupos()) $$;

-- Salir: tu lugar queda sin cuenta para no mover las cuentas de los demás; si era el último, se borra todo.
create or replace function public.grupo_salir(grupo uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.grupo_miembros m set user_id = null where m.grupo_id = grupo and m.user_id = auth.uid();
  if not found then raise exception 'No estás en ese grupo'; end if;
  delete from public.grupos g where g.id = grupo and not exists (select 1 from public.grupo_miembros m where m.grupo_id = g.id and m.user_id is not null);
end $$;
do $$ declare fn text; begin
  foreach fn in array array['grupo_crear(text,text,text[])','grupo_ver(text)','grupo_unirse(text,text,uuid)','grupo_anotar(uuid,text,uuid,date,numeric,text,jsonb,text)','grupo_quitar(uuid)','grupo_salir(uuid)'] loop
    execute 'revoke all on function public.' || fn || ' from public, anon';
    execute 'grant execute on function public.' || fn || ' to authenticated';
  end loop;
end $$;

/* ═══ v18: más formas de entrar e importar archivos ══════════════════════ */
-- «uid»: el pase es para vincular Google a una cuenta que ya está abierta, no para entrar.
alter table public.pareos add column if not exists uid uuid references auth.users on delete cascade;

-- Movimientos de un archivo del banco. Lo que ya estaba (misma cantidad, mismo sentido y fecha
-- cercana) no se repite; cada movimiento guardado sólo puede «gastar» una fila del archivo.
create index if not exists movimientos_user_monto on public.movimientos (user_id, m, f);
create or replace function public.importar_movimientos(uid uuid, filas jsonb, lote text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; q text; faltan jsonb := '{}'; nuevos int := 0; rep int := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 13));
  if (select count(*) from public.movimientos where user_id = uid and fmt = 'X') + jsonb_array_length(filas) > 20000 then
    raise exception 'Llegaste al máximo de 20,000 movimientos importados';
  end if;
  drop table if exists pg_temp.usados;
  create temp table usados (id text primary key) on commit drop;
  for paso in 1..2 loop  -- primero los del mismo día; luego hasta 3 días de diferencia (fecha de cargo)
    for r in select (n - 1)::int i, x from jsonb_array_elements(filas) with ordinality t(x, n)
             where paso = 1 or faltan ? (n - 1)::text order by n loop
      select m.id into q from public.movimientos m
        where m.user_id = uid and m.m = (r.x->>'m')::numeric and (m.tipo = 'deposito') = (r.x->>'tipo' = 'deposito')
          and abs(m.f - (r.x->>'f')::date) <= case paso when 1 then 0 else 3 end
          and coalesce(m.extra->>'lote', '') <> lote and not exists (select 1 from pg_temp.usados z where z.id = m.id)
          and (nullif(r.x->>'tj', '') is null or m.tj is null or (m.tj !~ '^\d{3,4}$' and m.fmt <> 'X') or right(m.tj, 3) = right(r.x->>'tj', 3))
        order by abs(m.f - (r.x->>'f')::date), (m.clave = r.x->>'clave') desc, m.id limit 1;
      if q is not null then
        insert into pg_temp.usados values (q); rep := rep + 1;
      elsif paso = 1 then
        faltan := faltan || jsonb_build_object(r.i::text, 1);
      else
        insert into public.movimientos (user_id, id, f, h, m, tipo, c, tj, clave, cat_auto, fmt, extra)
        values (uid, 'x' || lote || r.i, (r.x->>'f')::date, nullif(r.x->>'h', ''), (r.x->>'m')::numeric, r.x->>'tipo', r.x->>'c',
                nullif(r.x->>'tj', ''), r.x->>'clave', r.x->>'cat_auto', 'X', jsonb_build_object('fuentes', 'X', 'lote', lote));
        nuevos := nuevos + 1;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('nuevos', nuevos, 'repetidos', rep, 'lote', lote);
end $$;

-- Deshacer sólo quita lo que ese archivo agregó y ningún otro aviso ha confirmado después.
create or replace function public.deshacer_importacion(uid uuid, xlote text) returns int
language sql security definer set search_path = '' as $$
  with b as (delete from public.movimientos where user_id = uid and fmt = 'X' and extra->>'lote' = xlote and extra->>'fuentes' = 'X' returning 1)
  select count(*)::int from b $$;

-- Cuentas que nadie terminó de crear: sin llave, sin haber entrado o sin un solo movimiento.
create or replace function public.limpiar_cuentas_sin_terminar() returns int
language sql security definer set search_path = '' as $$
  with b as (delete from auth.users u where u.created_at < now() - interval '1 day'
    and (u.last_sign_in_at is null or (u.email like '%@cuenta.invalid' and not exists (select 1 from auth.webauthn_credentials w where w.user_id = u.id)))
    and not exists (select 1 from public.movimientos m where m.user_id = u.id)
    and not exists (select 1 from public.tokens t where t.user_id = u.id)
    and not exists (select 1 from public.enlaces e where e.user_id = u.id)
    and not exists (select 1 from public.perfiles p where p.user_id = u.id and p.ajustes <> '{}'::jsonb)
    returning 1)
  select count(*)::int from b $$;
revoke all on function public.importar_movimientos(uuid, jsonb, text), public.deshacer_importacion(uuid, text), public.limpiar_cuentas_sin_terminar() from public, anon, authenticated;
grant execute on function public.importar_movimientos(uuid, jsonb, text), public.deshacer_importacion(uuid, text), public.limpiar_cuentas_sin_terminar() to service_role;
select cron.schedule('limpiar-cuentas-finanzas', '41 9 * * *', 'select public.limpiar_cuentas_sin_terminar()');

/* ═══ v18: beneficios de cada tarjeta, investigados solos ════════════════ */
-- Uno por producto (no por persona): sólo se guarda lo que una página pública confirma.
create table if not exists public.beneficios (
  prod text primary key,                 -- «banamex|joy»
  banco text not null, nombre text not null,
  tasas jsonb not null default '{}'::jsonb,   -- {giro: %} comprobado
  tope numeric, promos jsonb not null default '[]'::jsonb, ventajas jsonb not null default '[]'::jsonb,
  sin_cashback boolean not null default false,
  fuentes jsonb not null default '[]'::jsonb,
  estado text not null default 'nuevo',  -- nuevo, buscando, listo, sin_datos
  visto timestamptz, intento timestamptz, creado timestamptz not null default now()
);
alter table public.beneficios enable row level security;
revoke all on public.beneficios from anon, authenticated;
grant select on public.beneficios to authenticated;
drop policy if exists "beneficios legibles" on public.beneficios;
create policy "beneficios legibles" on public.beneficios for select to authenticated using (true);
-- Cada hora revisa a lo más un producto con más de una semana (copia la llamada del cron de sincronizar, que lleva la clave).
select cron.schedule('beneficios-finanzas', '37 * * * *', replace((select command from cron.job where jobname = 'sincronizar-finanzas'), '/sincronizar', '/beneficios'));

/* ═══ v20: recordatorios un día antes de cada cobro ══════════════════════ */
-- Un buzón por aparato que pidió avisos, y lo que se va a recordar (lo calcula el teléfono).
create table if not exists public.buzones (
  endpoint text primary key check (length(endpoint) between 20 and 1000 and endpoint like 'https://%'),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  visto date, creado timestamptz not null default now()
);
create index if not exists buzones_user on public.buzones(user_id);
create table if not exists public.agendas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and length(items::text) < 40000),
  actualizado timestamptz not null default now()
);
alter table public.buzones enable row level security;
alter table public.agendas enable row level security;
revoke all on public.buzones, public.agendas from anon, authenticated;
grant select, insert, update, delete on public.buzones, public.agendas to authenticated;
drop policy if exists "buzon propio" on public.buzones;
create policy "buzon propio" on public.buzones for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "agenda propia" on public.agendas;
create policy "agenda propia" on public.agendas for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- A lo más 10 aparatos por persona: el más viejo se va.
create or replace function public.tope_buzones() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.buzones where user_id = new.user_id and endpoint in (select b.endpoint from public.buzones b where b.user_id = new.user_id order by b.creado desc offset 10);
  return null;
end $$;
revoke all on function public.tope_buzones() from public, anon, authenticated;
drop trigger if exists tope_buzones on public.buzones;
create trigger tope_buzones after insert on public.buzones for each row execute function public.tope_buzones();
-- 9:00 de la mañana en el centro de México.
select cron.schedule('recordar-finanzas', '0 15 * * *', replace((select command from cron.job where jobname = 'sincronizar-finanzas'), '/sincronizar', '/recordar'));

-- v23: correos que no son Gmail (iCloud, Yahoo, Outlook…). La persona sólo ve cuál es y si funciona; la contraseña, nadie.
create table if not exists public.cuentas_correo (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('imap', 'microsoft')),
  correo text not null,
  servidor text,
  secreto_cifrado text not null,
  estado text not null default 'ok',
  historial_completo boolean not null default false,
  ultima_sync timestamptz,
  creado timestamptz not null default now(),
  unique (user_id, correo)
);
alter table public.cuentas_correo enable row level security;
revoke all on public.cuentas_correo from anon, authenticated;
grant select (id, user_id, tipo, correo, estado, ultima_sync, creado) on public.cuentas_correo to authenticated;
drop policy if exists "correos propios" on public.cuentas_correo;
create policy "correos propios" on public.cuentas_correo for select to authenticated using (user_id = (select auth.uid()));
create table if not exists public.buzon_uso (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null default current_date,
  n int not null default 0,
  primary key (user_id, dia)
);
alter table public.buzon_uso enable row level security;
revoke all on public.buzon_uso from anon, authenticated;
create or replace function public.contar_buzon(uid uuid) returns int
language sql security definer set search_path = '' as $$
  insert into public.buzon_uso as a (user_id, n) values (uid, 1)
  on conflict (user_id, dia) do update set n = a.n + 1 returning n;
$$;
revoke all on function public.contar_buzon(uuid) from public, anon, authenticated;
grant execute on function public.contar_buzon(uuid) to service_role;

-- Copia de movimientos retirados por una corrección. Sólo la ve el servidor.
create table if not exists public.respaldo_movimientos (like public.movimientos, motivo text, guardado timestamptz default now());
alter table public.respaldo_movimientos enable row level security;
revoke all on public.respaldo_movimientos from anon, authenticated;
alter table public.respaldo_movimientos drop constraint if exists respaldo_usuario;
alter table public.respaldo_movimientos add constraint respaldo_usuario foreign key (user_id) references auth.users(id) on delete cascade;

-- ── v27: entrar con el correo que ya está conectado ─────────────────────────
alter table public.cuentas_correo add column if not exists entra boolean not null default false;
grant select (entra) on public.cuentas_correo to authenticated;
create unique index if not exists cuentas_correo_entra on public.cuentas_correo (correo) where entra;
-- Intentos de entrar por día. La clave es una huella: no guarda correos ni direcciones.
create table if not exists public.entradas_uso (k text not null, dia date not null default (now() at time zone 'America/Mexico_City')::date, n int not null default 0, primary key (k, dia));
alter table public.entradas_uso enable row level security;
revoke all on public.entradas_uso from anon, authenticated;
create or replace function public.contar_entrada(kk text) returns int
language sql security definer set search_path = '' as $$
  delete from public.entradas_uso where dia < (now() at time zone 'America/Mexico_City')::date - 2;
  insert into public.entradas_uso as a (k, n) values (left(kk, 60), 1)
  on conflict (k, dia) do update set n = a.n + 1 returning n;
$$;
revoke all on function public.contar_entrada(text) from public, anon, authenticated;
grant execute on function public.contar_entrada(text) to service_role;

-- ── v27: facturas. Cada quien ve sólo las suyas. ────────────────────────────
create table if not exists public.facturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  estado text not null default 'por' check (estado in ('por', 'pedida', 'lista', 'no')), -- por pedir · pedida · ya llegó · no la quiero
  mov text check (length(mov) <= 80),
  tienda text check (length(tienda) <= 40),
  comercio text check (length(comercio) <= 160),
  f date, total numeric(14, 2),
  datos jsonb not null default '{}'::jsonb check (length(datos::text) <= 6000),
  uuid text check (uuid ~ '^[0-9A-F-]{36}$'), rfc_emisor text check (length(rfc_emisor) <= 13), rfc_receptor text check (length(rfc_receptor) <= 13),
  xml text check (length(xml) <= 400000), sat text, sat_f timestamptz, origen text check (length(origen) <= 20),
  creado timestamptz not null default now(), actualizado timestamptz not null default now(),
  unique (user_id, uuid)
);
create index if not exists facturas_usuario on public.facturas (user_id, f desc);
alter table public.facturas enable row level security;
revoke all on public.facturas from anon, authenticated;
grant select, insert, update, delete on public.facturas to authenticated;
drop policy if exists "facturas propias" on public.facturas;
create policy "facturas propias" on public.facturas for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create or replace function public.tope_facturas() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.facturas x where x.user_id = new.user_id) >= 4000 then raise exception 'Ya tienes 4,000 facturas guardadas.'; end if;
  return new;
end $$;
revoke all on function public.tope_facturas() from public, anon, authenticated;
drop trigger if exists tope_facturas on public.facturas;
create trigger tope_facturas before insert on public.facturas for each row execute function public.tope_facturas();
-- Hasta cuándo se revisó cada correo en busca de facturas.
alter table public.perfiles add column if not exists facturas_visto jsonb not null default '{}'::jsonb;

-- v37: atajos del iPhone ya firmados y con su enlace puesto. Se firman de antemano (tarda ~15 s y a veces falla) y se asignan
-- al instante; quien firma no sabe de quién será cada uno. Sin dueño, el enlace no sirve para nada.
create table if not exists public.atajos_listos (
  clave text primary key check (clave ~ '^[a-f0-9]{64}$'),
  tipo text not null check (tipo in ('nuevo', 'clasico')),
  version int not null,
  archivo text not null check (length(archivo) < 200000),
  user_id uuid references auth.users(id) on delete cascade,
  creado timestamptz not null default now(), tomado timestamptz
);
create index if not exists atajos_listos_usuario on public.atajos_listos (user_id);
alter table public.atajos_listos enable row level security;
revoke all on public.atajos_listos from anon, authenticated;

create or replace function public.dueno_enlace(k text) returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce((select e.user_id from public.enlaces e where e.clave = k), (select a.user_id from public.atajos_listos a where a.clave = k));
$$;
revoke all on function public.dueno_enlace(text) from public, anon, authenticated;
grant execute on function public.dueno_enlace(text) to service_role;

-- El mismo atajo cada vez que lo vuelva a bajar; si hay versión nueva, uno nuevo (el anterior sigue sirviendo).
create or replace function public.tomar_atajo(k text, xtipo text, xversion int) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid; r text;
begin
  select e.user_id into u from public.enlaces e where e.clave = k for update;
  if u is null then return null; end if;
  select a.archivo into r from public.atajos_listos a where a.user_id = u and a.tipo = xtipo and a.version = xversion limit 1;
  if r is null then
    update public.atajos_listos a set user_id = u, tomado = now()
      where a.clave = (select b.clave from public.atajos_listos b where b.user_id is null and b.tipo = xtipo and b.version = xversion order by b.creado limit 1 for update skip locked)
      returning a.archivo into r;
  end if;
  return r;
end $$;
revoke all on function public.tomar_atajo(text, text, int) from public, anon, authenticated;
grant execute on function public.tomar_atajo(text, text, int) to service_role;

create or replace function public.crear_enlace(renovar boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare k text; nueva text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  insert into public.enlaces as e (user_id, clave) values (auth.uid(), nueva)
    on conflict (user_id) do update set clave = case when renovar then excluded.clave else e.clave end
    returning clave into k;
  if renovar then delete from public.atajos_listos where user_id = auth.uid(); end if;
  return k;
end $$;
revoke all on function public.crear_enlace(boolean) from public, anon;
grant execute on function public.crear_enlace(boolean) to authenticated;
alter table public.atajos_listos add column if not exists bajado timestamptz;
-- Al bajarlo otra vez, iOS lo deja apagado: desde esta hora hay que volver a encenderlo.
create or replace function public.atajo_bajado(k text) returns void language sql security definer set search_path = '' as $$
  update public.atajos_listos a set bajado = now() from public.enlaces e where e.clave = k and a.user_id = e.user_id;
$$;
revoke all on function public.atajo_bajado(text) from public, anon, authenticated;
grant execute on function public.atajo_bajado(text) to service_role;
-- Cada 10 minutos repone los que falten (si hay suficientes, no hace nada).
select cron.schedule('atajos-finanzas', '*/10 * * * *', replace((select command from cron.job where jobname = 'sincronizar-finanzas'), '/sincronizar', '/atajo'));

-- ── v42: robot de facturas. La persona pide cada una; el robot sólo recibe la que va a hacer. ──
create table if not exists public.facturas_robot (
  id uuid primary key references public.facturas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tienda text not null check (length(tienda) <= 40), uso text not null check (uso ~ '^[A-Z]{1,2}\d\d$'), reg text not null check (reg ~ '^\d{3}$'),
  estado text not null default 'cola' check (estado in ('cola', 'haciendo', 'lista', 'ayuda', 'revisar')), -- ayuda: no salió · revisar: pudo haber salido
  motivo text check (length(motivo) <= 30), detalle text check (length(detalle) <= 240),
  creado timestamptz not null default now(), tomado timestamptz, fin timestamptz
);
create index if not exists facturas_robot_cola on public.facturas_robot (creado) where estado in ('cola', 'haciendo');
create index if not exists facturas_robot_usuario on public.facturas_robot (user_id);
alter table public.facturas_robot enable row level security;
revoke all on public.facturas_robot from anon, authenticated;
grant select, delete on public.facturas_robot to authenticated;
drop policy if exists "robot propio" on public.facturas_robot;
create policy "robot propio" on public.facturas_robot for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "robot cancelar" on public.facturas_robot;
create policy "robot cancelar" on public.facturas_robot for delete to authenticated using (user_id = (select auth.uid()) and estado = 'cola');
/* Desde la v43 sirve para cualquier tienda: basta la dirección que trae el ticket. «mano»: la página espera a la persona (captcha). */
alter table public.facturas_robot alter column tienda drop not null;
alter table public.facturas_robot add column if not exists url text;
alter table public.facturas_robot drop constraint if exists facturas_robot_url_check;
alter table public.facturas_robot add constraint facturas_robot_url_check check (length(url) <= 300 and url ~ '^https?://');
alter table public.facturas_robot drop constraint if exists facturas_robot_estado_check;
alter table public.facturas_robot add constraint facturas_robot_estado_check check (estado in ('cola', 'haciendo', 'mano', 'lista', 'ayuda', 'revisar'));
drop index if exists public.facturas_robot_cola;
create index if not exists facturas_robot_fila on public.facturas_robot (creado) where estado in ('cola', 'haciendo', 'mano');
/* Entrega la siguiente. Una que se quedó a medias NO se repite: pudo haber salido y sería una factura doble. */
drop function if exists public.tomar_factura();
create function public.tomar_factura() returns table (id uuid, user_id uuid, tienda text, url text, uso text, reg text) language plpgsql security definer set search_path = '' as $$
begin
  update public.facturas_robot r set estado = 'revisar', motivo = 'corte', fin = now() where r.estado in ('haciendo', 'mano') and r.tomado < now() - interval '35 minutes';
  delete from public.robot_pantalla p where p.visto < now() - interval '10 minutes';
  return query update public.facturas_robot r set estado = 'haciendo', tomado = now()
    where r.id = (select x.id from public.facturas_robot x where x.estado = 'cola' order by x.creado limit 1 for update skip locked)
    returning r.id, r.user_id, r.tienda, r.url, r.uso, r.reg;
end $$;
revoke all on function public.tomar_factura() from public, anon, authenticated;
grant execute on function public.tomar_factura() to service_role;

/* La pantalla en vivo mientras la persona ayuda. Sólo ella la ve y se borra al terminar. */
create table if not exists public.robot_pantalla (
  id uuid primary key references public.facturas_robot(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
  n int not null default 0, img text check (length(img) <= 900000), w int not null, h int not null, toques jsonb not null default '[]', visto timestamptz not null default now()
);
create index if not exists robot_pantalla_usuario on public.robot_pantalla (user_id);
alter table public.robot_pantalla enable row level security;
revoke all on public.robot_pantalla from anon, authenticated;
/* La app: trae la imagen sólo si cambió desde la que ya tiene. */
create or replace function public.ver_robot(q uuid, tengo int) returns table (n int, img text, w int, h int) language sql stable security definer set search_path = '' as $$
  select p.n, case when p.n > coalesce(tengo, 0) then p.img end, p.w, p.h from public.robot_pantalla p where p.id = q and p.user_id = auth.uid();
$$;
/* La app: lo que la persona tocó o escribió. */
create or replace function public.tocar_robot(q uuid, t jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(t) <> 'object' or length(t::text) > 400 or coalesce(t->>'t', '') not in ('toca', 'mueve', 'escribe', 'borra', 'sigue', 'deja') then return false; end if;
  update public.robot_pantalla p set toques = p.toques || jsonb_build_array(t) where p.id = q and p.user_id = auth.uid() and jsonb_array_length(p.toques) < 40;
  return found;
end $$;
/* El robot: deja la imagen y se lleva los toques, en un solo paso para que no se pierda ninguno. */
create or replace function public.mirar_robot(q uuid, i text, an int, al int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; u uuid;
begin
  select r.user_id into u from public.facturas_robot r where r.id = q and r.estado in ('haciendo', 'mano'); if u is null then return null; end if;
  select p.toques into v from public.robot_pantalla p where p.id = q for update;
  insert into public.robot_pantalla as p (id, user_id, n, img, w, h) values (q, u, 1, i, coalesce(an, 460), coalesce(al, 820))
    on conflict (id) do update set n = p.n + (i is not null)::int, img = coalesce(i, p.img), w = coalesce(an, p.w), h = coalesce(al, p.h), toques = '[]', visto = now();
  return coalesce(v, '[]');
end $$;
revoke all on function public.ver_robot(uuid, int), public.tocar_robot(uuid, jsonb), public.mirar_robot(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.ver_robot(uuid, int), public.tocar_robot(uuid, jsonb) to authenticated;
grant execute on function public.mirar_robot(uuid, text, int, int) to service_role;

/* Lo que el robot aprende de cada página. Nada de personas: sólo por dónde se entra, qué casilla es cada dato y cómo le fue. */
create table if not exists public.robot_memoria (
  sitio text primary key check (length(sitio) <= 120), camino jsonb not null default '[]', mapa jsonb not null default '{}', orden jsonb not null default '[]',
  bien int not null default 0, mal int not null default 0, -- mal: seguidas sin lograrlo
  motivo text check (length(motivo) <= 30), visto timestamptz not null default now()
);
alter table public.robot_memoria enable row level security;
revoke all on public.robot_memoria from anon, authenticated;
grant select on public.robot_memoria to authenticated;
drop policy if exists "memoria del robot" on public.robot_memoria;
create policy "memoria del robot" on public.robot_memoria for select to authenticated using (true);
/* Suma lo nuevo a lo que ya sabía. ok nulo: llegó bien pero el ticket no pasó, no cuenta a favor ni en contra. Si falla dos veces seguidas con lo aprendido, lo olvida y vuelve a explorar. */
create or replace function public.aprender_robot(s text, ok boolean, mo text, ca jsonb, ma jsonb, o jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.robot_memoria as r (sitio, camino, mapa, orden, bien, mal, motivo) values (s, coalesce(ca, '[]'), coalesce(ma, '{}'), coalesce(o, '[]'), coalesce(ok, false)::int, (not coalesce(ok, true))::int, mo)
  on conflict (sitio) do update set
    camino = case when ca is not null then ca when ok is false and r.mal >= 1 then '[]' else r.camino end,
    mapa = case when ma is not null then r.mapa || ma when ok is false and r.mal >= 1 then '{}' else r.mapa end,
    orden = case when o is not null then o when ok is false and r.mal >= 1 then '[]' else r.orden end,
    bien = r.bien + coalesce(ok, false)::int, mal = case when ok then 0 when ok is null then r.mal else r.mal + 1 end, motivo = mo, visto = now();
$$;
revoke all on function public.aprender_robot(text, boolean, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.aprender_robot(text, boolean, text, jsonb, jsonb, jsonb) to service_role;

-- ── v45: gasolineras. Precios públicos de la Comisión Nacional de Energía; nada de ninguna persona. ──
create table if not exists public.gasolineras (
  id int primary key, n text not null, lat double precision not null, lon double precision not null,
  r numeric(5,2), p numeric(5,2), d numeric(5,2),
  celda int not null,                    -- cuadro de una décima de grado (~11 km): lo único que dice el teléfono
  visto timestamptz not null default now()
);
create index if not exists gasolineras_celda on public.gasolineras (celda);
alter table public.gasolineras enable row level security;
revoke all on public.gasolineras from anon, authenticated;
grant select on public.gasolineras to authenticated;
drop policy if exists "gasolineras legibles" on public.gasolineras;
create policy "gasolineras legibles" on public.gasolineras for select to authenticated using (true);
create or replace function public.poner_gasolineras(filas jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare k int;
begin
  insert into public.gasolineras (id, n, lat, lon, r, p, d, celda, visto)
    select x.id, x.n, x.lat, x.lon, x.r, x.p, x.d, floor((x.lat + 90) * 10)::int * 10000 + floor((x.lon + 180) * 10)::int, now()
    from jsonb_to_recordset(filas) as x(id int, n text, lat double precision, lon double precision, r numeric, p numeric, d numeric)
  on conflict (id) do update set n = excluded.n, lat = excluded.lat, lon = excluded.lon, r = excluded.r, p = excluded.p, d = excluded.d, celda = excluded.celda, visto = excluded.visto;
  get diagnostics k = row_count;
  delete from public.gasolineras where visto < now() - interval '7 days';
  return k;
end $$;
revoke all on function public.poner_gasolineras(jsonb) from public, anon, authenticated;
grant execute on function public.poner_gasolineras(jsonb) to service_role;
select cron.schedule('gasolina-finanzas', '23 11,23 * * *', replace((select command from cron.job where jobname = 'sincronizar-finanzas'), '/sincronizar', '/gasolina'));
