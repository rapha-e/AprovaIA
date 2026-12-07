"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Copy, Link2, Sparkles } from "lucide-react";

/**
 * Script compacto executado na aba já logada do cursinho (Gran Cursos etc.).
 * Extrai títulos limpos + URLs diretas das aulas/PDFs visíveis na tela,
 * sem scraping externo, sem senha e sem bloqueio anti-bot.
 */
const EXTRACTOR_SCRIPT = `(()=>{const bad=/logout|sair|perfil|suporte|ajuda|assinatura|planos|termos|privacidade|notific|home|inicio|questoes\\.gran/i;const disc=(document.querySelector('h1,h2,[class*="disciplina"],[class*="title"]')?.innerText||'').trim().slice(0,80);const seen=new Set();const out=[];document.querySelectorAll('a[href]').forEach(a=>{try{const u=new URL(a.href,location.href);if(u.origin!==location.origin||u.href===location.href||bad.test(u.href))return;const raw=(a.innerText||a.getAttribute('title')||'').replace(/\\b\\d{1,2}:\\d{2}(?::\\d{2})?\\b/g,' ').replace(/\\s+/g,' ').trim();if(raw.length<5||seen.has(u.href))return;seen.add(u.href);out.push({title:raw.slice(0,180),url:u.href,disciplineHint:disc||undefined});}catch(e){}});const json=JSON.stringify(out,null,2);const msg='✅ '+out.length+' links de aulas capturados! Volte ao AprovaIA e cole no campo de importação.';if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).then(()=>alert(msg)).catch(()=>prompt(msg,json));}else{prompt(msg,json);}})();`;

const BOOKMARKLET_HREF = `javascript:${encodeURIComponent(EXTRACTOR_SCRIPT)}`;

export function GranSyncPanel({
  planId,
  providerName,
  courseTitle,
  baseCourseUrl,
}: {
  planId: string;
  providerName: string;
  courseTitle: string;
  baseCourseUrl?: string;
}) {
  const router = useRouter();
  const bookmarkRef = useRef<HTMLAnchorElement>(null);

  const [copiedBookmark, setCopiedBookmark] = useState(false);
  const [capturedRaw, setCapturedRaw] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (bookmarkRef.current) {
      bookmarkRef.current.setAttribute("href", BOOKMARKLET_HREF);
    }
  }, []);

  function handleCopyBookmarkScript() {
    navigator.clipboard.writeText(BOOKMARKLET_HREF);
    setCopiedBookmark(true);
    setTimeout(() => setCopiedBookmark(false), 2500);
  }

  async function handleImportCaptured() {
    setFeedback(null);

    let parsed: { title: string; url: string; disciplineHint?: string }[];
    try {
      const json = JSON.parse(capturedRaw.trim());
      if (!Array.isArray(json) || json.length === 0) {
        throw new Error("O JSON precisa ser uma lista com pelo menos 1 aula.");
      }
      parsed = json;
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? `Formato inválido: ${err.message}`
            : "Cole exatamente o JSON copiado pelo botão Capturar Aulas no Gran.",
      });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/ai/map-course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          providerName: providerName || "Gran Cursos",
          courseTitle: courseTitle || "Pacote Completo",
          baseCourseUrl: baseCourseUrl || undefined,
          capturedLessons: parsed,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao mapear aulas.");

      setCapturedRaw("");
      setFeedback({
        type: "success",
        text: `Mapeamento concluído! ${data.insertedCount} aulas com links diretos salvas (${data.linkedTopicsCount} tópicos vinculados ao link exato da aula).`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Falha no mapeamento.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-5">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-indigo-900">
          <Link2 className="h-4 w-4 text-indigo-700" />
          <h3 className="text-sm font-bold">
            Capturar Links Exatos de Cada Aula (1 Clique no Gran Cursos)
          </h3>
        </div>
        <p className="text-xs leading-relaxed text-stone-600">
          Para o botão <strong>Abrir Aula</strong> levar direto ao vídeo/PDF
          exato do dia (sem bloqueio anti-bot e sem pedir sua senha):
        </p>
      </div>

      {/* Passo 1: Arrastar Bookmarklet */}
      <div className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-4 text-xs">
        <p className="font-semibold text-stone-800">
          1. Arraste este botão para a barra de favoritos do seu navegador (só
          precisa fazer 1 vez):
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <a
            ref={bookmarkRef}
            onClick={(e) => {
              e.preventDefault();
              handleCopyBookmarkScript();
            }}
            className="inline-flex cursor-grab items-center gap-2 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-800 active:cursor-grabbing"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Capturar Aulas → AprovaIA</span>
          </a>

          <button
            type="button"
            onClick={handleCopyBookmarkScript}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-stone-700 hover:bg-[#F1EEE7]"
          >
            {copiedBookmark ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span>Código copiado!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar código do favorito</span>
              </>
            )}
          </button>
        </div>
        <p className="text-[11px] text-stone-500">
          2. Abra sua disciplina/curso no <strong>Gran Cursos</strong> e clique
          no favorito <strong>Capturar Aulas → AprovaIA</strong>. Ele copia
          automaticamente todos os títulos + links diretos das aulas.
        </p>
      </div>

      {/* Passo 3: Colar JSON capturado */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-stone-800">
          3. Cole aqui o resultado copiado (Ctrl+V) para a IA vincular cada aula
          ao tópico certo:
        </label>
        <textarea
          rows={4}
          value={capturedRaw}
          onChange={(e) => setCapturedRaw(e.target.value)}
          placeholder='[{"title": "Aula 01 - Princípios da Computação Forense", "url": "https://www.grancursosonline.com.br/aluno/..."}]'
          className="w-full rounded-xl border border-stone-200 bg-white p-3 font-mono text-xs text-stone-900 placeholder:text-stone-400"
        />
        <button
          type="button"
          disabled={loading || !capturedRaw.trim()}
          onClick={handleImportCaptured}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          <span>
            {loading
              ? "Mapeando links reais com IA (Tier 1)..."
              : "Mapear Links Diretos das Aulas (Tier 1)"}
          </span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-3 py-2 text-xs ${
            feedback.type === "error"
              ? "border border-rose-200 bg-rose-50 text-rose-900"
              : "border border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
