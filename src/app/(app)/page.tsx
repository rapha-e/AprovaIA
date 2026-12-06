import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Cpu,
  Flame,
  Layers,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { getExecutionMode, getRoutePolicy } from "@/lib/ai-router";
import { calculateBlockMinutes, isSundayLockActive } from "@/lib/mentor-engine";

export default function TodayPage() {
  const blocks = calculateBlockMinutes(180, 50, 30, 20);
  const aiMode = getExecutionMode();
  const sundayLocked = isSundayLockActive(true);

  const tier1 = getRoutePolicy("GENERATE_DRILL");
  const tier2 = getRoutePolicy("EXTRACT_BANCA_DNA");
  const tier3 = getRoutePolicy("EVALUATE_DISCURSIVE");

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/25">
              <Flame className="h-3.5 w-3.5" />
              Ciclo 50 / 30 / 20
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 ring-1 ring-zinc-800">
              <Cpu className="h-3.5 w-3.5 text-sky-400" />
              IA:{" "}
              {aiMode === "manual_google_ai_pro"
                ? "Modo Google AI Pro (Custo Zero API)"
                : "Gemini API (Roteamento Ativo)"}
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-100 md:text-3xl">
            Hoje — Operação & Execução
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Fundação do Dia 1 pronta. Configure seu primeiro plano no Onboarding
            (qualquer concurso/banca) ou acompanhe a construção dos módulos da
            Sprint.
          </p>
        </div>

        <Link
          href="/onboarding"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
        >
          <Sparkles className="h-4 w-4" />
          <span>Configurar Plano no Onboarding</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Blocos 50/30/20 */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Bloco A · 50%
            </span>
            <Clock className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-zinc-100">
            {blocks.blockA} min
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Núcleo Específico (disciplinas de maior peso + micro-bateria
            imediata)
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              Bloco B · 30%
            </span>
            <Clock className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-zinc-100">
            {blocks.blockB} min
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Base Jurídica & Conhecimentos Gerais (lei seca, exceções e básicos)
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Bloco C · 20%
            </span>
            <Clock className="h-4 w-4 text-zinc-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-zinc-100">
            {blocks.blockC} min
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Revisão Espaçada (24h / 7d / 30d) + Caderno de Erros Calibrado
          </p>
        </div>
      </section>

      {/* Roteador de Modelos & Escudo Anti-Overengineering */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Roteamento Inteligente de Modelos (src/lib/ai-router.ts)
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Cache-First no Supabase + Context Pruning + Fallback Manual Google
            AI Pro.
          </p>

          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-zinc-950/80 px-3 py-2 ring-1 ring-zinc-800/80">
              <div>
                <p className="font-semibold text-emerald-300">TIER 1 · FAST</p>
                <p className="text-zinc-500">
                  Edital, Cursinho, Micro-Baterias, Regra de Ouro
                </p>
              </div>
              <code className="rounded bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300">
                {tier1.model}
              </code>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-zinc-950/80 px-3 py-2 ring-1 ring-zinc-800/80">
              <div>
                <p className="font-semibold text-sky-300">
                  TIER 2 · REASONING
                </p>
                <p className="text-zinc-500">
                  DNA da Banca, Autópsia de Simulado, Rebalanceamento
                </p>
              </div>
              <code className="rounded bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300">
                {tier2.model}
              </code>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-zinc-950/80 px-3 py-2 ring-1 ring-zinc-800/80">
              <div>
                <p className="font-semibold text-amber-300">
                  TIER 3 · CRITICAL
                </p>
                <p className="text-zinc-500">
                  Espelho Discursiva (30 linhas) e Casos Interdisciplinares
                </p>
              </div>
              <code className="rounded bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300">
                {tier3.model}
              </code>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Escudo Anti-Overengineering & Próximo Passo
            </h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Status do bloqueio semanal de grade:{" "}
            <strong className="text-zinc-200">
              {sundayLocked
                ? "Ativo (Seg–Sáb focado em execução; ajustes estruturais no Domingo)"
                : "Domingo — Janela de ajuste semanal aberta"}
            </strong>
            .
          </p>

          <div className="mt-4 space-y-2 text-xs text-zinc-300">
            <p className="font-semibold text-zinc-200">
              Checklist para ativar persistência real:
            </p>
            <ol className="list-inside list-decimal space-y-1.5 text-zinc-400">
              <li>
                Crie um projeto no Supabase e execute{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-200">
                  supabase/migrations/001_initial_schema.sql
                </code>
                .
              </li>
              <li>
                Copie{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-200">
                  .env.example
                </code>{" "}
                para{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-200">
                  .env.local
                </code>{" "}
                e cole sua URL e Anon Key.
              </li>
              <li>
                Avance para o <strong>Dia 2 da Sprint</strong>: Onboarding
                agnóstico + Parser de Edital + Vínculo Gran Cursos.
              </li>
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}
