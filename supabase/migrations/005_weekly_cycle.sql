-- ============================================================================
-- AprovaIA — Migração 005: Ciclo Semanal Rotativo (Segunda a Domingo)
-- Execute no SQL Editor do Supabase
-- ============================================================================

alter table public.study_plans
  add column if not exists weekly_cycle jsonb not null default '{}'::jsonb;
