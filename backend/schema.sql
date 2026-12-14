-- PhoneGuard AI Diagnostic — Supabase / PostgreSQL Schema
-- Optional cloud synchronization schema (all diagnostics work offline locally by default)

create extension if not exists "pgcrypto";

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  app_device_id text unique not null,
  device_name text not null,
  manufacturer text,
  model text,
  os_name text not null,
  os_version text,
  platform text not null check (platform in ('web', 'android', 'ios')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.diagnostic_scans (
  id text primary key,
  app_device_id text not null references public.devices(app_device_id) on delete cascade,
  scan_type text not null check (scan_type in ('deep', 'quick')),
  overall_score integer check (overall_score is null or (overall_score >= 0 and overall_score <= 100)),
  category text not null,
  data_coverage_percent integer not null check (data_coverage_percent >= 0 and data_coverage_percent <= 100),
  confidence text not null check (confidence in ('High', 'Moderate', 'Limited')),
  telemetry_json jsonb not null,
  detected_issues_json jsonb not null default '[]'::jsonb,
  recommendations_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_diagnostic_scans_device_created
  on public.diagnostic_scans (app_device_id, created_at desc);

create table if not exists public.predictive_warnings (
  id text not null,
  app_device_id text not null references public.devices(app_device_id) on delete cascade,
  title text not null,
  description text not null,
  risk_level text not null,
  subsystem text not null,
  basis text not null,
  recommended_action text not null,
  detected_at timestamptz not null default now(),
  primary key (id, app_device_id)
);

create table if not exists public.app_releases (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('android-apk', 'google-play', 'ios-appstore', 'pwa')),
  version text not null,
  release_date date not null,
  file_size_bytes bigint,
  min_os text not null,
  sha256_checksum text,
  download_url text,
  status text not null check (status in ('available', 'coming_soon')),
  release_notes text not null
);

-- Row Level Security: Users only access records tied to their authenticated user or scoped sync token
alter table public.devices enable row level security;
alter table public.diagnostic_scans enable row level security;
alter table public.predictive_warnings enable row level security;
alter table public.app_releases enable row level security;

create policy "Public read releases"
  on public.app_releases for select
  using (true);
