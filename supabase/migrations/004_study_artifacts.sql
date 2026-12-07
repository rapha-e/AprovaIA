-- ============================================================================
-- AprovaIA — Migração 004: Estúdio de Revisão (Mapa Mental, Aula Clipe, Áudio-Resumo)
-- Execute no SQL Editor do Supabase
-- ============================================================================

create table if not exists public.study_artifacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid not null references public.syllabus_topics(id) on delete cascade,
  artifact_type text not null check (artifact_type in ('MIND_MAP', 'STORY_CLIP', 'AUDIO_SUMMARY')),
  content jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(topic_id, artifact_type)
);

create index if not exists idx_study_artifacts_plan_topic
  on public.study_artifacts(plan_id, topic_id, artifact_type);

drop trigger if exists set_updated_at_study_artifacts on public.study_artifacts;
create trigger set_updated_at_study_artifacts
  before update on public.study_artifacts
  for each row execute function public.handle_updated_at();

alter table public.study_artifacts enable row level security;

drop policy if exists "owner_all_study_artifacts" on public.study_artifacts;
create policy "owner_all_study_artifacts"
  on public.study_artifacts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
