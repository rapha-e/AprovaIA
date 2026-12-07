"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Clock, Copy, Link2, Sparkles } from "lucide-react";

/**
 * Bookmarklet V3 — Captura 100% do curso no Gran Cursos Online:
 * - TODAS as disciplinas
 * - TODAS as videoaulas com duração exata (_tempo_duracao em segundos), ordem (nr_ordem) e status (visualizado)
 * - TODOS os PDFs com estimativa de leitura por páginas e status (visualizado)
 * - URLs diretas exatas (Base64 URL-encoded)
 */
const EXTRACTOR_SCRIPT = `(async()=>{const toast=(t,bg)=>{let d=document.getElementById('aprovaia-toast');if(!d){d=document.createElement('div');d.id='aprovaia-toast';Object.assign(d.style,{position:'fixed',top:'16px',right:'16px',zIndex:999999,padding:'12px 16px',borderRadius:'12px',color:'#fff',fontFamily:'sans-serif',fontSize:'13px',fontWeight:'600',boxShadow:'0 10px 30px rgba(0,0,0,.25)',maxWidth:'380px'});document.body.appendChild(d);}d.style.background=bg||'#166534';d.textContent=t;};const copyOut=(arr,discCount)=>{const json=JSON.stringify(arr);const msg='✅ '+arr.length+' aulas (vídeos com duração + PDFs) capturadas de '+discCount+' disciplinas! Volte ao AprovaIA e dê Ctrl+V.';toast(msg,'#166534');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).catch(()=>prompt(msg,json));}else{prompt(msg,json);}setTimeout(()=>{const d=document.getElementById('aprovaia-toast');if(d)d.remove();},9000);};try{if(!location.hostname.includes('grancursosonline.com.br')){toast('Abra a página do seu curso no Gran Cursos antes de clicar.','#b45309');return;}const linkEl=document.querySelector('a[href*="/codigo/"]');const m=linkEl&&linkEl.href.match(/\\/codigo\\/([^\\/]+)/);if(!m||!m[1]){toast('Não encontrei o código do curso nesta página. Abra a tela principal do curso no Gran.','#b91c1c');return;}const cod=m[1];const base='https://jornada-aluno-api.grancursosonline.com.br/curso/conteudo/aula/codigo/'+cod;const get=async u=>{const r=await fetch(u,{credentials:'include'});if(!r.ok)return[];const j=await r.json();return Array.isArray(j)?j:(j.data||j.itens||[]);};toast('⏳ AprovaIA: lendo todas as disciplinas, durações e links...','#1e40af');const out=[];const seen=new Set();const discsSeen=new Set();let order=0;for(const tipo of ['video','pdf']){const discs=await get(base+'/tipo/'+tipo+'?audiobooks=true');for(const d of discs){const dName=(d.nome||d.st_nome||'Geral').trim();discsSeen.add(dName);toast('⏳ Lendo '+tipo.toUpperCase()+': '+dName+'...','#1e40af');const blocos=await get(base+'/tipo/'+tipo+'/disciplina/'+d.id+'?audiobooks=true&pag=1&limit=100');for(const b of blocos){const bTitle=(b.desc||'').replace(/\\s+/g,' ').trim();const itens=await get(base+'/tipo/'+tipo+'/disciplina/'+d.id+'/conteudo/'+b.id+'?audiobooks=true&pag=1&limit=200');for(const it of itens){if(tipo==='video'){if(!it.id_video)continue;const url='https://www.grancursosonline.com.br/aluno/curso/video/codigo/'+cod+'/v/'+encodeURIComponent(it.id_video);if(seen.has(url))continue;seen.add(url);order++;const dur=Number(it._tempo_duracao||0);out.push({title:((it.st_titulo_novo||bTitle||'Videoaula')+(it.professor?' — '+it.professor:'')).replace(/\\s+/g,' ').trim().slice(0,180),url,disciplineName:dName,moduleTitle:bTitle.slice(0,160),materialType:'VIDEO',durationSeconds:dur>0?dur:1200,sortOrder:order,completed:Boolean(it.visualizado)});}else{if(!it.id_aula_pdf)continue;const url='https://www.grancursosonline.com.br/aluno/aula-pdf/curso/codigo/'+cod+'/a/'+encodeURIComponent(it.id_aula_pdf);if(seen.has(url))continue;seen.add(url);order++;const pages=Number(it.nr_paginas||30);const estSec=Math.min(7200,Math.max(1200,Math.round(pages*45)));out.push({title:((it.st_titulo||bTitle||'PDF')+(it.nr_paginas?' ('+it.nr_paginas+' pág.)':'')).replace(/\\s+/g,' ').trim().slice(0,180),url,disciplineName:dName,moduleTitle:bTitle.slice(0,160),materialType:'PDF',durationSeconds:estSec,sortOrder:order,completed:Boolean(it.visualizado)});}}}}}copyOut(out,discsSeen.size);}catch(e){toast('❌ Erro ao capturar aulas: '+e.message,'#b91c1c');}})();`;

const BOOKMARKLET_HREF = `javascript:${encodeURIComponent(EXTRACTOR_SCRIPT)}`;

export function GranSyncPanel({
  planId,
  providerName,
  courseTitle,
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

  async function handleSyncAllLessons() {
    setFeedback(null);

    let parsed: unknown[];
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
      const res = await fetch("/api/courses/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          providerName: providerName || "Gran Cursos",
          courseTitle: courseTitle || "Curso Completo",
          replaceExisting: true,
          lessons: parsed,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Erro ao sincronizar aulas.");

      setCapturedRaw("");
      setFeedback({
        type: "success",
        text: `Sincronização concluída (0 tokens de IA)! ${data.videosCount} videoaulas + ${data.pdfsCount} PDFs importados (${data.totalHours}h de curso) com durações reais para a Playlist do Dia.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Falha na sincronização.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-indigo-900">
            <Link2 className="h-4 w-4 text-indigo-700" />
            <h3 className="text-sm font-bold">
              Sincronizar Curso Completo (Vídeos + Duração Real + PDFs)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
            <Clock className="h-3 w-3" />
            Playlist Automática · 0 Tokens
          </span>
        </div>
        <p className="text-xs leading-relaxed text-stone-600">
          Captura <strong>100% das videoaulas com o tempo exato de cada vídeo</strong>,
          a ordem oficial, o que você já assistiu e os PDFs do Gran Cursos. Na
          tela <strong>Hoje</strong>, o sistema monta automaticamente a playlist
          exata que cabe no seu bloco (ex.: 90 min / 54 min).
        </p>
      </div>

      {/* Passo 1 */}
      <div className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-4 text-xs">
        <p className="font-semibold text-stone-800">
          1. Arraste este botão atualizado para a barra de favoritos (substitua
          o antigo):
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
            <span>Sincronizar Gran → AprovaIA</span>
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
          2. Abra a página principal do seu curso no{" "}
          <strong>Gran Cursos</strong> e clique no favorito{" "}
          <strong>Sincronizar Gran → AprovaIA</strong>. Aguarde ~5 segundos até
          o aviso verde confirmar a captura de todas as disciplinas.
        </p>
      </div>

      {/* Passo 3 */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-stone-800">
          3. Cole aqui (Ctrl+V) o JSON capturado para salvar todas as aulas e
          durações no banco:
        </label>
        <textarea
          rows={4}
          value={capturedRaw}
          onChange={(e) => setCapturedRaw(e.target.value)}
          placeholder='[{"title": "Hierarquia de Memória II — Edward Melo", "url": "https://...", "durationSeconds": 1595, "materialType": "VIDEO"}]'
          className="w-full rounded-xl border border-stone-200 bg-white p-3 font-mono text-xs text-stone-900 placeholder:text-stone-400"
        />
        <button
          type="button"
          disabled={loading || !capturedRaw.trim()}
          onClick={handleSyncAllLessons}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          <span>
            {loading
              ? "Importando aulas e durações..."
              : "Sincronizar Todas as Aulas & Montar Playlists"}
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
