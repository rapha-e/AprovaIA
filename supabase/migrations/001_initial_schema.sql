-- ============================================================================
-- AprovaIA — Schema Inicial (PostgreSQL / Supabase + RLS)
-- Arquitetura Agnóstica de Concurso & Multi-Tenant Ready
-- ============================================================================

create extension if not exists "pgcrypto";

-- Função auxiliar para manter updated_at sincronizado
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Planos de Estudo / Concursos (Arquitetura Aberta e Multi-Tenant Ready)
create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  banca_name text not null,
  penalty_factor numeric(3,2) not null default 1.00,
  daily_target_minutes int not null default 180 check (daily_target_minutes > 0),
  ratio_specific int not null default 50 check (ratio_specific >= 0 and ratio_specific <= 100),
  ratio_basic int not null default 30 check (ratio_basic >= 0 and ratio_basic <= 100),
  ratio_review int not null default 20 check (ratio_review >= 0 and ratio_review <= 100),
  rescue_mode_minutes int not null default 60 check (rescue_mode_minutes > 0),
  lock_schedule_until_sunday boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint study_plans_ratios_sum check (ratio_specific + ratio_basic + ratio_review = 100)
);

-- 2. Edital Verticalizado & Termômetro de Aprendizado
create table if not exists public.syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  area text not null check (area in ('ESPECIFICO', 'BASICO_JURIDICO')),
  discipline text not null,
  topic text not null,
  subtopic text,
  priority text not null default 'MEDIA' check (priority in ('ALTA', 'MEDIA', 'BAIXA')),
  incidence_score int not null default 0,
  is_cross_domain_bridge boolean not null default false,
  thermometer text not null default 'NEUTRO' check (thermometer in ('NEUTRO', 'VERDE', 'AMARELO', 'VERMELHO')),
  net_accuracy_pct numeric(5,2) not null default 0,
  status text not null default 'NAO_INICIADO' check (status in ('NAO_INICIADO', 'EM_ANDAMENTO', 'REVISANDO', 'VALIDADO')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Vínculo com Aulas e PDFs do Cursinho (Ex.: Gran Cursos)
create table if not exists public.course_mappings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  provider_name text not null default 'Gran Cursos',
  course_title text not null,
  lesson_title text not null,
  material_type text not null default 'PDF_E_VIDEO' check (material_type in ('PDF', 'VIDEO', 'PDF_E_VIDEO', 'QUESTOES')),
  course_url text,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Corpus de Provas Anteriores
create table if not exists public.past_exam_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  banca text not null,
  exam_title text not null,
  exam_year int,
  question_number text,
  statement text not null,
  official_answer text not null,
  discipline text not null,
  created_at timestamptz not null default now()
);

-- 5. DNA da Banca por Disciplina / Tópico
create table if not exists public.banca_dna_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  banca text not null,
  discipline text not null,
  topic_id uuid references public.syllabus_topics(id) on delete cascade,
  primary_sources text[] not null default '{}',
  trap_patterns text[] not null default '{}',
  question_style_summary text not null,
  updated_at timestamptz not null default now(),
  unique(plan_id, banca, discipline, topic_id)
);

-- 6. Banco de Questões Geradas para Micro-Baterias (Cache-First)
create table if not exists public.generated_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  banca text not null,
  discipline text not null,
  is_cross_domain_bridge boolean not null default false,
  question_format text not null default 'CERTO_ERRADO' check (question_format in ('CERTO_ERRADO', 'MULTIPLA_ESCOLHA')),
  statement text not null,
  options jsonb,
  expected_answer text not null,
  poison_explanation text not null,
  explanation text not null,
  created_at timestamptz not null default now()
);

-- 7. Sessões do Timer Líquido (Regra 50/30/20 + Modo Resgate)
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  study_date date not null default current_date,
  block_code text not null check (block_code in ('A_ESPECIFICO', 'B_BASICO_JURIDICO', 'C_REVISAO_ERROS', 'RESGATE')),
  planned_minutes int not null,
  actual_minutes int not null,
  notes text,
  created_at timestamptz not null default now()
);

-- 8. Baterias de Questões & Nota Líquida
create table if not exists public.question_drills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  drill_date date not null default current_date,
  banca text not null,
  discipline text not null,
  source_type text not null default 'MICRO_BATERIA_IA' check (source_type in ('MICRO_BATERIA_IA', 'SIMULADO', 'PROVA_ANTERIOR')),
  correct_count int not null default 0,
  wrong_count int not null default 0,
  blank_count int not null default 0,
  net_score numeric(6,2) not null default 0,
  created_at timestamptz not null default now()
);

-- 9. Caderno de Erros & Revisão Espaçada (24h / 7d / 30d)
create table if not exists public.error_notebook (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  discipline text not null,
  outcome_type text not null check (outcome_type in ('ERREI_COM_PENALIDADE', 'BRANCO_OU_DUVIDA')),
  root_cause text not null default 'BASE' check (root_cause in ('BASE', 'PEGADINHA_LITERALIDADE', 'ATENCAO')),
  poison_assertion text not null,
  golden_rule text not null,
  review_stage text not null default '24H' check (review_stage in ('24H', '7D', '30D', 'ARCHIVED')),
  next_review_at timestamptz not null default (now() + interval '24 hours'),
  consecutive_hits int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. Arena Discursiva / Estudos de Caso (30 Linhas / 45 Min)
create table if not exists public.discursive_drills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.study_plans(id) on delete cascade,
  topic_id uuid references public.syllabus_topics(id) on delete set null,
  prompt_title text not null,
  case_prompt text not null,
  mirror_criteria text not null,
  user_response text,
  line_count int not null default 0,
  duration_seconds int not null default 0,
  self_score numeric(4,2),
  created_at timestamptz not null default now()
);

-- 11. Telemetria do Roteador Inteligente de Modelos e Tokens
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.study_plans(id) on delete set null,
  task_type text not null,
  model_tier text not null,
  model_name text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_hit boolean not null default false,
  estimated_cost_usd numeric(10,6) not null default 0,
  created_at timestamptz not null default now()
);

-- Índices essenciais
create index if not exists idx_plans_user_active on public.study_plans(user_id, is_active);
create index if not exists idx_syllabus_plan_disc on public.syllabus_topics(plan_id, discipline);
create index if not exists idx_course_mappings_plan_topic on public.course_mappings(plan_id, topic_id);
create index if not exists idx_past_exams_plan_disc on public.past_exam_questions(plan_id, discipline);
create index if not exists idx_generated_q_plan_topic on public.generated_questions(plan_id, topic_id);
create index if not exists idx_errors_plan_next_review on public.error_notebook(plan_id, next_review_at) where review_stage <> 'ARCHIVED';
create index if not exists idx_sessions_plan_date on public.study_sessions(plan_id, study_date);
create index if not exists idx_drills_plan_date on public.question_drills(plan_id, drill_date);
create index if not exists idx_ai_logs_user_date on public.ai_usage_logs(user_id, created_at);

-- Triggers de updated_at
drop trigger if exists set_updated_at_study_plans on public.study_plans;
create trigger set_updated_at_study_plans
  before update on public.study_plans
  for each row execute function public.handle_updated_at();

drop trigger if exists set_updated_at_syllabus_topics on public.syllabus_topics;
create trigger set_updated_at_syllabus_topics
  before update on public.syllabus_topics
  for each row execute function public.handle_updated_at();

drop trigger if exists set_updated_at_banca_dna_profiles on public.banca_dna_profiles;
create trigger set_updated_at_banca_dna_profiles
  before update on public.banca_dna_profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists set_updated_at_error_notebook on public.error_notebook;
create trigger set_updated_at_error_notebook
  before update on public.error_notebook
  for each row execute function public.handle_updated_at();

-- RPC: Transição do Ciclo Espaçado 24h -> 7d -> 30d -> ARCHIVED
create or replace function public.advance_error_review(
  p_error_id uuid,
  p_was_correct boolean
)
returns public.error_notebook
language plpgsql
security invoker
as $$
declare
  v_row public.error_notebook;
  v_next_stage text;
  v_next_review timestamptz;
  v_hits int;
  v_outcome text;
begin
  select * into v_row
  from public.error_notebook
  where id = p_error_id and user_id = auth.uid();

  if not found then
    raise exception 'Registro de erro não encontrado ou sem permissão.';
  end if;

  if p_was_correct then
    v_hits := v_row.consecutive_hits + 1;
    v_outcome := v_row.outcome_type;

    case v_row.review_stage
      when '24H' then
        v_next_stage := '7D';
        v_next_review := now() + interval '7 days';
      when '7D' then
        v_next_stage := '30D';
        v_next_review := now() + interval '30 days';
      when '30D' then
        v_next_stage := 'ARCHIVED';
        v_next_review := now();
      else
        v_next_stage := 'ARCHIVED';
        v_next_review := now();
    end case;
  else
    v_hits := 0;
    v_next_stage := '24H';
    v_next_review := now() + interval '24 hours';
    v_outcome := 'ERREI_COM_PENALIDADE';
  end if;

  update public.error_notebook
  set
    review_stage = v_next_stage,
    next_review_at = v_next_review,
    consecutive_hits = v_hits,
    outcome_type = v_outcome
  where id = p_error_id and user_id = auth.uid()
  returning * into v_row;

  return v_row;
end;
$$;

-- RLS por usuário em todas as tabelas
do $$
declare
  tbl text;
begin
  for tbl in select unnest(array[
    'study_plans',
    'syllabus_topics',
    'course_mappings',
    'past_exam_questions',
    'banca_dna_profiles',
    'generated_questions',
    'study_sessions',
    'question_drills',
    'error_notebook',
    'discursive_drills',
    'ai_usage_logs'
  ]) loop
    execute format('alter table public.%I enable row level security;', tbl);
    execute format('drop policy if exists "owner_all_%I" on public.%I;', tbl, tbl);
    execute format(
      'create policy "owner_all_%I" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id);',
      tbl, tbl
    );
  end loop;
end $$;
