-- FRA Navi – Tabellen für die Edge Function „fra-flight“. Noch NICHT angelegt.
-- Zugriff hat nur die Function (service_role): RLS ist an, es gibt keine Policy,
-- und den Rollen anon und authenticated sind alle Rechte entzogen.

create table public.franavi_cache (
  schluessel text primary key,
  daten      jsonb not null,
  am         timestamptz not null default now()
);
create table public.franavi_verbrauch (
  tag    date not null,
  quelle text not null,
  anzahl integer not null default 0,
  primary key (tag, quelle)
);
create table public.franavi_hinweise (
  id         bigint generated always as identity primary key,
  flug       text not null check (flug ~ '^[A-Z0-9]{3,8}$'),
  art        text not null check (art in ('abholung', 'info')),
  text       text not null check (char_length(text) between 1 and 300),
  treffpunkt text check (char_length(treffpunkt) <= 120),
  bis        timestamptz not null,
  am         timestamptz not null default now()
);
create index franavi_hinweise_flug_bis on public.franavi_hinweise (flug, bis);

alter table public.franavi_cache     enable row level security;
alter table public.franavi_verbrauch enable row level security;
alter table public.franavi_hinweise  enable row level security;
revoke all on public.franavi_cache, public.franavi_verbrauch, public.franavi_hinweise from anon, authenticated;

-- Zählt eine bezahlte Abfrage und sagt, ob sie noch ins Tageslimit passt
create function public.franavi_zaehle(p_quelle text, p_max integer) returns boolean
language sql security invoker set search_path = '' as $$
  insert into public.franavi_verbrauch as v (tag, quelle, anzahl)
  values ((now() at time zone 'Europe/Berlin')::date, p_quelle, 1)
  on conflict (tag, quelle) do update set anzahl = v.anzahl + 1
  returning anzahl <= p_max;
$$;
revoke execute on function public.franavi_zaehle(text, integer) from public, anon, authenticated;
grant  execute on function public.franavi_zaehle(text, integer) to service_role;
