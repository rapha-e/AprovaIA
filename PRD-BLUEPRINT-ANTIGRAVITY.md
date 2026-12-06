# PRD & Blueprint Técnico Definitivo — AprovaIA (Plataforma Agêntica de Mentoria e Estudos para Concursos)

## 1. Visão Geral e Posicionamento Arquitetural
Sistema web de mentoria adaptativa e execução diária para preparação de alto nível em concursos públicos.
- **Arquitetura Agnóstica & Multi-Tenant Ready:** O sistema nasce sem edital ou cargo hard-coded. No `/onboarding`, o usuário cria seu plano (`study_plans`) informando cargo/órgão, banca organizadora, fator de penalidade por erro (ex.: estilo Cebraspe `1 errada anula 1 certa`), carga horária líquida diária (ex.: 3h/dia) e faz upload/cola do **Edital**, da **grade de aulas do cursinho** (ex.: Gran Cursos) e de **provas anteriores (Corpus da Banca)**. Todas as tabelas são isoladas por `user_id` com Row Level Security (RLS) no Supabase, permitindo uso individual imediato e futura evolução para SaaS multi-tenant.
- **Modo Híbrido de IA + Roteamento Inteligente de Modelos:** Projetado para máxima eficiência de tokens e custo zero/mínimo. Aceita tanto chamadas programáticas via **Gemini API** com roteamento automático por complexidade de tarefa (`Tier 1 Fast`, `Tier 2 Reasoning`, `Tier 3 Critical`) quanto **importação manual de JSON estruturado** gerado pelo usuário na interface web do **Google AI Pro**, sempre priorizando cache no Supabase (`Cache-First`).

---

## 2. Stack Tecnológica
- **Framework:** Next.js 16 (App Router, TypeScript strict)
- **UI & Estilização:** React 19, Tailwind CSS v4, Lucide React (interface mobile-first, limpa, alto contraste, máxima velocidade de operação diária)
- **Backend & Banco:** Supabase (PostgreSQL, Auth, Storage, Row Level Security)
- **Validação & Contratos:** Zod para validação estrita dos schemas de saída dos pipelines de IA e importações JSON
- **Deploy:** Vercel

---

## 3. Regras de Negócio e Inteligência de Mentoria

1. **Modelo de Execução Diária 50 / 30 / 20:**
   - **Bloco A (50% do tempo líquido — ex.: 90 min):** Núcleo Específico / Disciplinas de maior peso.
   - **Bloco B (30% do tempo líquido — ex.: 60 min):** Núcleo Básico / Jurídico / Conhecimentos Gerais.
   - **Bloco C (20% do tempo líquido — ex.: 30 min):** Revisão Espaçada (**24h / 7d / 30d**) e refazimento do Caderno de Erros.

2. **Estudo Reverso (Gatilho 80% / 65%):**
   - **Nota Líquida >= 80%** na micro-bateria inicial: marca o tópico como `VALIDADO`, pula teoria longa do cursinho e mantém apenas revisão espaçada.
   - **Nota Líquida entre 65% e 79%:** direciona apenas para os subtópicos errados e leitura cirúrgica de lei seca/resumo.
   - **Nota Líquida < 65%:** libera o estudo completo da aula/PDF vinculado do cursinho antes de novas baterias.

3. **Ciclo Fechado de Validação & Termômetro Semafórico:**
   - Ao encerrar um bloco de estudo, o sistema dispara uma **micro-bateria de 5 a 10 questões inéditas** calibradas pelo **DNA da Banca** + exemplos reais (*few-shot*).
   - **VERDE (`>= 80%` líquido e sem erro grave de base):** Avança normalmente no edital e agenda manutenção `7d`/`30d`.
   - **AMARELO (`60%` a `79%` líquido):** Injeta micro-revisão de 15 minutos no próximo bloco da mesma disciplina.
   - **VERMELHO (`< 60%` líquido):** Bloqueia avanço no subtópico, envia falhas para o Caderno de Erros e aumenta prioridade no rebalanceamento semanal.

4. **Caderno de Erros Calibrado & Ciclo 24h / 7d / 30d:**
   - Separa **`ERREI_COM_PENALIDADE`** (perda de ponto líquido / excesso de confiança) de **`BRANCO_OU_DUVIDA`** (sem perda líquida).
   - Registra **Causa Raiz** (`BASE`, `PEGADINHA_LITERALIDADE`, `ATENCAO`), **Veneno da Assertiva** (expressão restritiva, inversão de fluxo ou meia-verdade) e **Regra de Ouro** (máx. 3 linhas).
   - **Transição:** Acerto na revisão avança `24H -> 7D (+7d) -> 30D (+30d) -> ARCHIVED`. Erro na revisão reseta para `24H (+24h)` e zera sequência de acertos.

5. **Modo Resgate (Anti-Abandono):**
   - Botão acionável em dias de imprevisto (teto configurável, padrão 45–60 min): suspende matéria nova, executa apenas a fila de revisão vencida (`24h`/`7d`) + 15 questões rápidas e empurra a fila para frente sem acumular dívida de horas no dia seguinte.

6. **Escudo Anti-Overengineering:**
   - Alterações estruturais na grade semanal ficam travadas de segunda a sábado (o app abre direto na tela **Hoje / Executar**), liberando edição completa da grade aos domingos.

7. **Preparação Complementar & Interseção:**
   - **Tag de Interseção (`is_cross_domain_bridge`):** Identifica tópicos híbridos do edital (ex.: cruzamento entre normas técnicas de TI/forense e requisitos legais do CPP) para forçar questões interdisciplinares.
   - **Caso Rápido do Dia & Arena Discursiva (`/discursiva`):** Cronômetro de 45 minutos, contador de até 30 linhas e espelho objetivo de correção por quesito.

8. **Métricas Reais de Desempenho (`/desempenho`):**
   - **Taxa de Acerto Líquido:** `Nota Líquida / Total de Itens`.
   - **Índice de Contaminação por Erro:** `Erradas / Total Marcado` (mede o estrago do `-1` sobre o que foi tentado).
   - **Taxa de Brancos Calibrada:** `Em Branco / Total de Itens` (com alertas contra chute excessivo ou conservadorismo extremo).
   - **Cobertura Validada:** Percentual de tópicos do edital com status `VALIDADO` e termômetro `VERDE`.

---

## 4. Roteamento Inteligente de Modelos e Gestão de Tokens (`src/lib/ai-router.ts`)

Toda operação de IA passa por um roteador centralizado com **4 regras obrigatórias**:
1. **Cache-First no Supabase:** Antes de invocar qualquer modelo, verifica `generated_questions`, `banca_dna_profiles` ou `course_mappings`. Se já existe registro válido, retorna do banco com `cache_hit = true` (custo zero).
2. **Roteamento por Complexidade (`model_tier`):**
   - **`TIER_1_FAST` (Flash / Flash-Lite):** `PARSE_SYLLABUS`, `MAP_COURSE`, `GENERATE_DRILL` (micro-baterias de 5 a 10 questões), `EXTRACT_ERROR_RULE` (veneno da assertiva + regra de ouro). Schema JSON estrito via Zod e saída enxuta.
   - **`TIER_2_REASONING` (Pro / Thinking):** `EXTRACT_BANCA_DNA` (análise de lote de provas anteriores), `SIMULADO_AUTOPSY` e `REBALANCE_WEEK`. Executado apenas sob demanda ou em lote.
   - **`TIER_3_CRITICAL` (Pro com Espelho):** `EVALUATE_DISCURSIVE` (avaliação de texto de 30 linhas contra espelho objetivo) e `GENERATE_CROSS_BRIDGE_CASE`.
3. **Context Pruning (Poda de Janela):** Nunca envia histórico completo de sessões ou provas inteiras de uma vez; envia apenas o resumo do `banca_dna_profiles` + até 3 exemplos reais (*few-shot*) do tópico alvo.
4. **Modo Manual Google AI Pro + Telemetria (`ai_usage_logs`):** Cada tarefa possui um botão *"Gerar Prompt para Google AI Pro / Importar JSON"* como alternativa gratuita sem consumir API, registrando todas as execuções e economias em `ai_usage_logs`.

---

## 5. Arquitetura de Rotas (`src/app/`)

- `/login` — Autenticação via Supabase Auth.
- `/onboarding` — Wizard em 4 etapas: (1) Definição de Cargo, Banca, Fator de Penalidade e Carga Horária 50/30/20; (2) Upload/Cola do Edital (ou importação JSON do Google AI Pro); (3) Vínculo da Grade do Cursinho (ex.: Gran Cursos); (4) Upload de Provas Anteriores + Gabaritos para gerar o DNA da Banca.
- `/` (**Hoje — Operação & Timer**) — Tela principal travada: timer líquido pausável para Blocos A/B/C, botão **Modo Resgate**, atalho direto para a aula/PDF vinculado do cursinho, fila de revisão vencida (`24h/7d/30d`) e **Caso Rápido do Dia**.
- `/edital` — Árvore verticalizada do edital ativo, filtros por área/disciplina/termômetro, score de incidência 80/20, tag `[PONTE INTERDISCIPLINAR]` e aula vinculada.
- `/corpus` — Gestão do acervo de provas anteriores, estatística de incidência por assunto e visualização/edição do **DNA da Banca**.
- `/bateria` — Arena de validação pós-bloco (5 a 10 questões geradas via DNA da banca + *few-shot*), cálculo imediato de **Nota Líquida**, atualização do termômetro e envio automático de erros/dúvidas para `/erros`.
- `/erros` — Caderno de Erros espaçado (`ERREI_COM_PENALIDADE` vs `BRANCO_OU_DUVIDA`), registro de "Veneno da Assertiva" e "Regra de Ouro", filtro por estágio (`24H`, `7D`, `30D`, `ARCHIVED`) e fluxo de revisão.
- `/discursiva` — Treino de estudo de caso / prova discursiva (45 min, contador de 30 linhas e espelho de pontuação).
- `/desempenho` — Dashboard de Métricas (Taxa de Acerto Líquido, Contaminação por Erro, Taxa de Brancos, Cobertura Validada), Rebalanceamento Semanal e Monitor de Consumo/Economia de Tokens (`ai_usage_logs`).

---

## 6. Modelagem SQL no Supabase (PostgreSQL + RLS)

```sql
create extension if not exists "pgcrypto";

-- 1. Planos de Estudo / Concursos (Arquitetura Aberta e Multi-Tenant Ready)
create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  banca_name text not null,
  penalty_factor numeric(3,2) not null default 1.00,
  daily_target_minutes int not null default 180,
  ratio_specific int not null default 50,
  ratio_basic int not null default 30,
  ratio_review int not null default 20,
  rescue_mode_minutes int not null default 60,
  lock_schedule_until_sunday boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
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
  material_type text not null default 'PDF_E_VIDEO',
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
  question_format text not null default 'CERTO_ERRADO',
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
  source_type text not null default 'MICRO_BATERIA_IA',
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

-- Índices
create index if not exists idx_syllabus_plan_disc on public.syllabus_topics(plan_id, discipline);
create index if not exists idx_errors_plan_next_review on public.error_notebook(plan_id, next_review_at) where review_stage <> 'ARCHIVED';
create index if not exists idx_sessions_plan_date on public.study_sessions(plan_id, study_date);
create index if not exists idx_drills_plan_date on public.question_drills(plan_id, drill_date);
create index if not exists idx_ai_logs_user_date on public.ai_usage_logs(user_id, created_at);

-- RLS por usuário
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
```

---

## 7. Sprint Dedicada de Execução (7 Dias de Desenvolvimento)
- **Dia 1 — Fundação, Banco, Auth & Roteador de IA:** Setup Next.js 16 + TypeScript + Tailwind v4 + Lucide React + Zod; schema SQL completo no Supabase com RLS; `/login`, shell responsivo das rotas e `src/lib/ai-router.ts` (cache-first, roteamento por tier, importação JSON do Google AI Pro e log em `ai_usage_logs`).
- **Dia 2 — Onboarding Agnóstico, Edital & Vínculo Cursinho:** `/onboarding` (cargo, banca, fator de correção, carga horária 50/30/20, upload/cola de edital e mapeamento da grade de aulas do cursinho) + `/edital`.
- **Dia 3 — Corpus de Provas & DNA da Banca:** `/corpus` para upload de provas anteriores e gabaritos, cálculo de incidência 80/20 e geração/importação do `banca_dna_profiles`.
- **Dia 4 — Tela "Hoje", Timer 50/30/20 & Modo Resgate:** `/` com cronômetro líquido por bloco, botão Modo Resgate, atalho direto para a aula vinculada do cursinho, fila de revisão vencida e Escudo Anti-Overengineering (edição estrutural travada até domingo).
- **Dia 5 — Micro-Baterias IA & Termômetro Semafórico:** `/bateria` usando cache + DNA da banca + *few-shot*, cálculo de Nota Líquida, atualização automática do termômetro (`VERDE` / `AMARELO` / `VERMELHO`) e gatilho de estudo reverso (80% / 65%).
- **Dia 6 — Caderno de Erros (24h/7d/30d) & Arena Discursiva:** `/erros` (`ERREI_COM_PENALIDADE` vs `BRANCO_OU_DUVIDA`, veneno da assertiva, regra de ouro, fila do dia e transições `24H -> 7D -> 30D -> ARCHIVED`) e `/discursiva` (45 min, contador de 30 linhas e espelho de pontuação).
- **Dia 7 — Painel de Métricas, Deploy & Carga Inicial:** `/desempenho` (Taxa de Acerto Líquido, Contaminação por Erro, Taxa de Brancos, Rebalanceamento Semanal e Monitor de Tokens); deploy na Vercel; carga inicial do plano de Perito Criminal de Informática.
