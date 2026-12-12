begin;

create table if not exists public.furniture (
  slot integer primary key check (slot between 1 and 100),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  factory text not null default '' check (char_length(factory) <= 120),
  model text not null default '' check (char_length(model) <= 120),
  size text not null default '' check (char_length(size) <= 160),
  price_code text not null default '' check (price_code = '' or price_code ~ '^[0-9]{7,16}$'),
  cover text not null default '' check (char_length(cover) <= 300000),
  variants jsonb not null default '[]'::jsonb check (
    jsonb_typeof(variants) = 'array'
    and jsonb_array_length(variants) <= 8
    and octet_length(variants::text) <= 2405000
  ),
  updated_at timestamptz not null default now()
);

alter table public.furniture
  add column if not exists category text not null default '' check (char_length(category) <= 60),
  add column if not exists notes text not null default '' check (char_length(notes) <= 1200),
  add column if not exists gallery jsonb not null default '[]'::jsonb check (
    jsonb_typeof(gallery) = 'array'
    and jsonb_array_length(gallery) <= 3
    and octet_length(gallery::text) <= 901000
  );

alter table public.furniture enable row level security;
revoke all on table public.furniture from public, anon, authenticated;
grant select, insert, update on table public.furniture to authenticated;

drop policy if exists milano_editors on public.furniture;
create policy milano_editors on public.furniture
  for all to authenticated
  using (auth.jwt() -> 'app_metadata' ->> 'milano_editor' = 'true')
  with check (auth.jwt() -> 'app_metadata' ->> 'milano_editor' = 'true');

drop function if exists public.milano_furniture_by_slot(integer);
create function public.milano_furniture_by_slot(requested_slot integer)
returns table (
  slot integer, name text, factory text, model text, size text, price_code text,
  cover text, variants jsonb, updated_at timestamptz, category text, notes text, gallery jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.slot, f.name, f.factory, f.model, f.size, f.price_code,
    f.cover, f.variants, f.updated_at, f.category, f.notes, f.gallery
  from public.furniture as f
  where f.slot = requested_slot;
$$;

revoke all on function public.milano_furniture_by_slot(integer) from public, anon, authenticated;
grant execute on function public.milano_furniture_by_slot(integer) to anon, authenticated;

commit;
