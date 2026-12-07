-- ============================================================================
-- AprovaIA — Migração 002: Campos de Playlist por Duração Real das Aulas
-- Execute no SQL Editor do Supabase
-- ============================================================================

alter table public.course_mappings
  add column if not exists discipline_name text,
  add column if not exists module_title text,
  add column if not exists duration_seconds int not null default 0,
  add column if not exists sort_order int not null default 0;

create index if not exists idx_course_mappings_playlist
  on public.course_mappings(plan_id, completed, sort_order);
