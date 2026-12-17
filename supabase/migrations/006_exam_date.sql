-- ============================================================================
-- AprovaIA — Migração 006: Data da Prova (Contagem Regressiva & Ritmo Necessário)
-- Execute no SQL Editor do Supabase
-- ============================================================================

alter table public.study_plans
  add column if not exists exam_date date;
