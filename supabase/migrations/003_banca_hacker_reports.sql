-- ============================================================================
-- AprovaIA — Migração 003: Dossiê Estratégico "Hacker da Banca" (Cache-First)
-- Execute no SQL Editor do Supabase
-- ============================================================================

create table if not exists public.banca_hacker_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  exam_year_label text not null default 'Atual',
  exam_format_label text not null,
  report_data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(plan_id)
);

create index if not exists idx_hacker_reports_user_plan
  on public.banca_hacker_reports(user_id, plan_id);

drop trigger if exists set_updated_at_banca_hacker_reports on public.banca_hacker_reports;
create trigger set_updated_at_banca_hacker_reports
  before update on public.banca_hacker_reports
  for each row execute function public.handle_updated_at();

alter table public.banca_hacker_reports enable row level security;

drop policy if exists "owner_all_banca_hacker_reports" on public.banca_hacker_reports;
create policy "owner_all_banca_hacker_reports"
  on public.banca_hacker_reports
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
