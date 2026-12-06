import Link from "next/link";
import { ArrowRight, CalendarClock } from "lucide-react";

export function ModuleStub({
  sprintDay,
  title,
  description,
  capabilities,
}: {
  sprintDay: string;
  title: string;
  description: string;
  capabilities: string[];
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/25">
            <CalendarClock className="h-3.5 w-3.5" />
            {sprintDay}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-100">
            {title}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">{description}</p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 ring-1 ring-zinc-800 transition-colors hover:bg-zinc-800"
        >
          <span>Voltar para Hoje</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
        <h2 className="text-sm font-semibold text-zinc-200">
          Escopo previsto no Blueprint para este módulo
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-zinc-400">
          {capabilities.map((cap) => (
            <li key={cap} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span>{cap}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
