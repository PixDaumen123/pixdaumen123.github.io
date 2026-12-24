-- Kopffrei: Tabellen und Zeitplan für die Edge Function „kopffrei-wecker“.
-- Gespeichert werden nur Push-Adresse und Uhrzeiten. Keine Namen, keine Titel, keine Bewertungen.
-- Zugriff hat nur die Function (service_role): RLS ist an, es gibt keine Policy,
-- und den Rollen anon und authenticated sind alle Rechte entzogen.

create table public.kopffrei_geraete (
  id          uuid primary key,
  geheim_hash text not null check (geheim_hash ~ '^[0-9a-f]{64}$'),
  abo         text not null check (char_length(abo) between 20 and 1000),
  am          timestamptz not null default now()
);
create table public.kopffrei_wecker (
  geraet   uuid not null references public.kopffrei_geraete (id) on delete cascade,
  zeit     timestamptz not null,
  frei_ab  timestamptz not null default now(),   -- bis dahin ist der Weckruf in Arbeit
  versuche smallint not null default 0,
  primary key (geraet, zeit)
);
create index kopffrei_wecker_zeit on public.kopffrei_wecker (zeit);
create table public.kopffrei_einstellungen (
  schluessel text primary key,
  wert       text not null
);

alter table public.kopffrei_geraete       enable row level security;
alter table public.kopffrei_wecker        enable row level security;
alter table public.kopffrei_einstellungen enable row level security;
revoke all on public.kopffrei_geraete, public.kopffrei_wecker, public.kopffrei_einstellungen from anon, authenticated;

-- Ersetzt alle Weckzeiten eines Geräts. false: falsches Geheimnis oder Dienst voll.
create function public.kopffrei_abgleich(p_geraet uuid, p_hash text, p_abo text, p_zeiten timestamptz[]) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.kopffrei_geraete where id = p_geraet)
     and (select count(*) from public.kopffrei_geraete) >= 5000 then return false; end if;
  insert into public.kopffrei_geraete as g (id, geheim_hash, abo) values (p_geraet, p_hash, p_abo)
    on conflict (id) do update set abo = excluded.abo, am = now() where g.geheim_hash = excluded.geheim_hash;
  if not found then return false; end if;
  -- Fälliges bleibt stehen, es ist gerade unterwegs
  delete from public.kopffrei_wecker where geraet = p_geraet and zeit > now() and zeit <> all (p_zeiten);
  insert into public.kopffrei_wecker (geraet, zeit)
    select p_geraet, z from unnest(p_zeiten) z where z > now() and z < now() + interval '2 years' limit 200
    on conflict do nothing;
  return true;
end $$;

create function public.kopffrei_abmelden(p_geraet uuid, p_hash text) returns void
language sql security invoker set search_path = '' as $$
  delete from public.kopffrei_geraete where id = p_geraet and geheim_hash = p_hash;
$$;

-- Holt fällige Weckrufe und sperrt sie zwei Minuten, damit zwei Läufe nichts doppelt senden.
-- Nach fünf Versuchen oder sechs Stunden ist Schluss.
create function public.kopffrei_abholen() returns table (geraet uuid, zeit timestamptz, abo text)
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.kopffrei_wecker w where w.zeit < now() - interval '6 hours' or (w.versuche >= 5 and w.frei_ab <= now());
  delete from public.kopffrei_geraete g where g.am < now() - interval '400 days';
  return query
    update public.kopffrei_wecker w set frei_ab = now() + interval '2 minutes', versuche = w.versuche + 1
      from public.kopffrei_geraete g
     where g.id = w.geraet and (w.geraet, w.zeit) in (
       select x.geraet, x.zeit from public.kopffrei_wecker x where x.zeit <= now() and x.frei_ab <= now()
        order by x.zeit limit 500 for update skip locked)
    returning w.geraet, w.zeit, g.abo;
end $$;

create function public.kopffrei_zugestellt(p_geraet uuid, p_zeit timestamptz, p_weg boolean) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_weg then delete from public.kopffrei_geraete where id = p_geraet;
  else delete from public.kopffrei_wecker where geraet = p_geraet and zeit = p_zeit; end if;
end $$;

-- Legt einen Wert einmalig an und gibt den gültigen zurück (für das Schlüsselpaar des Push-Dienstes)
create function public.kopffrei_einmalig(p_schluessel text, p_wert text) returns text
language sql security invoker set search_path = '' as $$
  insert into public.kopffrei_einstellungen (schluessel, wert) select p_schluessel, p_wert where p_wert is not null on conflict do nothing;
  select wert from public.kopffrei_einstellungen where schluessel = p_schluessel;
$$;

revoke execute on function public.kopffrei_abgleich(uuid, text, text, timestamptz[]), public.kopffrei_abmelden(uuid, text),
  public.kopffrei_abholen(), public.kopffrei_zugestellt(uuid, timestamptz, boolean), public.kopffrei_einmalig(text, text) from public, anon, authenticated;
grant execute on function public.kopffrei_abgleich(uuid, text, text, timestamptz[]), public.kopffrei_abmelden(uuid, text),
  public.kopffrei_abholen(), public.kopffrei_zugestellt(uuid, timestamptz, boolean), public.kopffrei_einmalig(text, text) to service_role;

insert into public.kopffrei_einstellungen values ('cron', encode(extensions.gen_random_bytes(32), 'hex'));

-- Jede Minute nachsehen. Die Function wird nur gerufen, wenn wirklich etwas fällig ist.
select cron.schedule('kopffrei-wecker', '* * * * *', $$
  select net.http_post(
    url := 'https://ikjcmqlafpynogzirndz.supabase.co/functions/v1/kopffrei-wecker',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select wert from public.kopffrei_einstellungen where schluessel = 'cron')),
    body := '{"aktion":"senden"}'::jsonb)
  where exists (select 1 from public.kopffrei_wecker where zeit <= now() and frei_ab <= now());
$$);
