"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Dna,
  KeyRound,
  Mail,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) return;

    setLoading(true);
    setFeedback(null);

    try {
      const supabase = createClient();

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        router.push("/");
        router.refresh();
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) throw error;
        setFeedback({
          type: "success",
          text: "Conta criada! Verifique seu e-mail para confirmar o cadastro ou faça login.",
        });
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Erro ao autenticar no Supabase.";
      setFeedback({ type: "error", text: message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] lg:grid lg:grid-cols-12">
      {/* Painel Editorial Esquerdo (Desktop) */}
      <aside className="hidden lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:border-r lg:border-[#E7E3DA] lg:bg-[#F1EEE7] lg:p-12 xl:p-16">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold italic tracking-tight text-[#1F1D1A]">
              AprovaIA
            </p>
            <p className="text-xs text-[#6B655C]">
              Ambiente Editorial de Alta Performance
            </p>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-[#E5E0D6]">
            Feito para 3h líquidas sem cansaço visual
          </span>
          <h1 className="text-4xl font-bold italic leading-[1.12] tracking-tight text-[#1F1D1A]">
            Estudo calmo, precisão cirúrgica e revisão que não falha.
          </h1>
          <p className="text-sm leading-relaxed text-[#57524A]">
            Concurso não se vence acumulando horas brutas de leitura — vence-se
            alinhando edital, DNA da banca, nota líquida e revisão espaçada em
            um ambiente limpo que respeita o seu foco.
          </p>

          <div className="grid gap-3 pt-2">
            {[
              {
                icon: Clock,
                title: "Ciclo Líquido 50 / 30 / 20",
                desc: "Blocos equilibrados com Modo Resgate anti-abandono para dias corridos.",
              },
              {
                icon: Dna,
                title: "Engenharia Reversa & DNA da Banca",
                desc: "Micro-baterias calibradas no estilo exato da sua banca com Termômetro Semafórico.",
              },
              {
                icon: RotateCw,
                title: "Caderno de Erros 24h · 7d · 30d",
                desc: "Separa ERREI -1 de BRANCO 0 para eliminar excesso de confiança até o dia da prova.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-2xl bg-white/80 p-4 ring-1 ring-[#E7E3DA]"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-800/10 text-emerald-800">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1F1D1A]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#6B655C]">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-[#8A8377]">
          AprovaIA · Arquitetura agnóstica para qualquer edital e banca.
        </p>
      </aside>

      {/* Painel de Acesso Direito */}
      <main className="flex min-h-screen items-center justify-center px-5 py-12 lg:col-span-6 lg:px-12">
        <div className="w-full max-w-md space-y-6 rounded-3xl border border-[#E7E3DA] bg-white p-8 shadow-[0_12px_40px_-24px_rgba(31,29,26,0.18)]">
          <div className="space-y-2 text-center lg:text-left">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm lg:hidden">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold italic tracking-tight text-[#1F1D1A]">
              {mode === "login" ? "Bem-vindo de volta" : "Crie sua conta"}
            </h2>
            <p className="text-xs leading-relaxed text-[#6B655C]">
              {mode === "login"
                ? "Acesse sua central diária de foco, revisões e micro-baterias."
                : "Comece configurando seu concurso, banca e carga horária líquida."}
            </p>
          </div>

          {!configured && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="space-y-1.5">
                  <p className="font-semibold">Supabase ainda não conectado</p>
                  <p className="text-amber-800/90">
                    Preencha <code className="rounded bg-white px-1 ring-1 ring-amber-200">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
                    e <code className="rounded bg-white px-1 ring-1 ring-amber-200">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                    para ativar o login.
                  </p>
                  <Link
                    href="/"
                    className="mt-1 inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:underline"
                  >
                    <span>Explorar em modo local</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F1EEE7] p-1 ring-1 ring-[#E7E3DA]">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === "login"
                  ? "bg-white text-[#1F1D1A] shadow-xs"
                  : "text-[#6B655C] hover:text-[#1F1D1A]"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === "signup"
                  ? "bg-white text-[#1F1D1A] shadow-xs"
                  : "text-[#6B655C] hover:text-[#1F1D1A]"
              }`}
            >
              Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#44403C]">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8A8377]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  disabled={!configured || loading}
                  className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] py-2.5 pl-10 pr-3.5 text-sm text-[#1F1D1A] placeholder:text-[#A39B8F] focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#44403C]">
                Senha
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#8A8377]" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  disabled={!configured || loading}
                  className="w-full rounded-xl border border-[#E5E0D6] bg-[#FAF9F6] py-2.5 pl-10 pr-3.5 text-sm text-[#1F1D1A] placeholder:text-[#A39B8F] focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>

            {feedback && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  feedback.type === "error"
                    ? "border border-rose-200 bg-rose-50 text-rose-800"
                    : "border border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={!configured || loading}
              className="w-full rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "Processando..."
                : mode === "login"
                  ? "Acessar Painel de Estudos"
                  : "Criar Minha Conta"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
