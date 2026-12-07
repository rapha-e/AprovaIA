"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[AprovaIA ErrorBoundary]", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 ring-1 ring-rose-200">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-xl font-bold text-[#1F1D1A]">
        Algo inesperado aconteceu
      </h1>
      <p className="mt-1.5 text-xs leading-relaxed text-[#6B655C]">
        Não perdemos seus dados de estudo. Tente recarregar esta tela ou volte
        para a central Hoje.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Tentar novamente</span>
        </button>
        <Link
          href="/"
          className="rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#1F1D1A] hover:bg-[#F1EEE7]"
        >
          Voltar para Hoje
        </Link>
      </div>
    </div>
  );
}
