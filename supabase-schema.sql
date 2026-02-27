-- ============================================================
-- Fieldwise — species_content table
-- Run this in: Supabase Dashboard → SQL Editor → Run
-- ============================================================

create table if not exists public.species_content (
  id                  bigint generated always as identity primary key,

  -- Lookup key (matches iNaturalist taxon.name / preferred_common_name)
  scientific_name     text not null unique,
  common_name         text,

  -- Human-readable content
  description         text,
  what_to_do          text,

  -- Danger flags
  is_dangerous        boolean not null default false,
  danger_label        text,     -- e.g. "Venomous", "Aggressive if cornered"

  -- Invasive flags
  is_invasive         boolean not null default false,
  invasive_label      text,     -- short badge text, e.g. "Invasive"
  invasive_action     text,     -- e.g. "Do not release — report immediately"
  invasive_reportable boolean not null default false,

  -- Timestamps
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Index for fast lookups from the app
create index if not exists species_content_scientific_name_idx
  on public.species_content (scientific_name);

-- Auto-update updated_at on row changes
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists species_content_updated_at on public.species_content;
create trigger species_content_updated_at
  before update on public.species_content
  for each row execute function public.set_updated_at();

-- Allow anonymous reads (the app uses the anon key)
alter table public.species_content enable row level security;

create policy "Public read access"
  on public.species_content
  for select
  using (true);
