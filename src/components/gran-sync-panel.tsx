"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Check, Copy, Link2, Sparkles } from "lucide-react";

/**
 * Bookmarklet calibrado no DOM e na API autenticada real do Gran Cursos Online
 * (jornada-aluno-api.grancursosonline.com.br com credentials: 'include').
 * Captura TODAS as disciplinas, PDFs e Vídeos do curso com URLs exatas sem precisar
 * abrir accordions manualmente — e possui fallback genérico para outros cursinhos.
 */
const EXTRACTOR_SCRIPT = `(async()=>{const toast=(t,bg)=>{let d=document.getElementById('aprovaia-toast');if(!d){d=document.createElement('div');d.id='aprovaia-toast';Object.assign(d.style,{position:'fixed',top:'16px',right:'16px',zIndex:999999,padding:'12px 16px',borderRadius:'12px',color:'#fff',fontFamily:'sans-serif',fontSize:'13px',fontWeight:'600',boxShadow:'0 10px 30px rgba(0,0,0,.25)',maxWidth:'360px'});document.body.appendChild(d);}d.style.background=bg||'#166534';d.textContent=t;};const copyOut=(arr,discCount)=>{const json=JSON.stringify(arr,null,2);const msg='✅ '+arr.length+' aulas com links exatos capturadas'+(discCount?' ('+discCount+' disciplinas)':'')+'! Volte ao AprovaIA e dê Ctrl+V.';toast(msg,'#166534');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).catch(()=>prompt(msg,json));}else{prompt(msg,json);}setTimeout(()=>{const d=document.getElementById('aprovaia-toast');if(d)d.remove();},8000);};try{if(location.hostname.includes('grancursosonline.com.br')){const linkEl=document.querySelector('a[href*="/codigo/"]');const m=linkEl&&linkEl.href.match(/\\/codigo\\/([^\\/]+)/);if(m&&m[1]){const cod=m[1];const base='https://jornada-aluno-api.grancursosonline.com.br/curso/conteudo/aula/codigo/'+cod;const get=async u=>{const r=await fetch(u,{credentials:'include'});if(!r.ok)return[];const j=await r.json();return Array.isArray(j)?j:(j.data||j.itens||[]);};toast('⏳ AprovaIA: capturando todas as disciplinas e aulas do Gran...','#1e40af');const out=[];const seen=new Set();const discsSeen=new Set();for(const tipo of ['pdf','video']){const discs=await get(base+'/tipo/'+tipo+'?audiobooks=true');for(const d of discs){const dName=(d.nome||d.st_nome||'Geral').trim();discsSeen.add(dName);const blocos=await get(base+'/tipo/'+tipo+'/disciplina/'+d.id+'?audiobooks=true&pag=1&limit=100');for(const b of blocos){const itens=await get(base+'/tipo/'+tipo+'/disciplina/'+d.id+'/conteudo/'+b.id+'?audiobooks=true&pag=1&limit=200');if(tipo==='pdf'){for(const it of itens){if(!it.id_aula_pdf)continue;const url='https://www.grancursosonline.com.br/aluno/aula-pdf/curso/codigo/'+cod+'/a/'+encodeURIComponent(it.id_aula_pdf);if(seen.has(url))continue;seen.add(url);out.push({title:((b.desc?b.desc+' — ':'')+(it.st_titulo||'PDF')).replace(/\\s+/g,' ').trim().slice(0,180),url,disciplineHint:dName,materialType:'PDF'});}}else{const pick=itens.find(x=>x.id_video&&!x.visualizado)||itens.find(x=>x.id_video);if(pick){const url='https://www.grancursosonline.com.br/aluno/curso/video/codigo/'+cod+'/v/'+encodeURIComponent(pick.id_video);if(!seen.has(url)){seen.add(url);out.push({title:((b.desc||pick.st_titulo_novo||'Videoaula')+(pick.professor?' ('+pick.professor+')':'')).replace(/\\s+/g,' ').trim().slice(0,180),url,disciplineHint:dName,materialType:'VIDEO'});}}}}}}if(out.length>0){copyOut(out,discsSeen.size);return;}}}const bad=/logout|sair|perfil|suporte|ajuda|assinatura|planos|termos|privacidade|notific|home|inicio|questoes\\.gran/i;const disc=(document.querySelector('h1,h2')?.innerText||'').trim().slice(0,80);const seen=new Set();const out=[];document.querySelectorAll('a[href]').forEach(a=>{try{const u=new URL(a.href,location.href);if(u.origin!==location.origin||u.href===location.href||bad.test(u.href))return;const raw=(a.innerText||a.getAttribute('title')||'').replace(/\\b\\d{1,2}:\\d{2}(?::\\d{2})?\\b/g,' ').replace(/\\s+/g,' ').trim();if(raw.length<5||seen.has(u.href))return;seen.add(u.href);out.push({title:raw.slice(0,180),url:u.href,disciplineHint:disc||undefined});}catch(e){}});copyOut(out,0);}catch(e){toast('❌ Erro ao capturar aulas: '+e.message,'#b91c1c');}})();`;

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

    let parsed: {
      title: string;
      url: string;
      disciplineHint?: string;
      materialType?: "PDF" | "VIDEO" | "PDF_E_VIDEO" | "QUESTOES";
    }[];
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
            Capturar Todas as Aulas & Links Diretos do Gran Cursos (1 Clique)
          </h3>
        </div>
        <p className="text-xs leading-relaxed text-stone-600">
          Calibrado para a sala de aula do <strong>Gran Cursos</strong>: captura
          automaticamente todas as disciplinas, PDFs e videoaulas (sem precisar
          abrir nenhuma aba ou accordion) e traz os links diretos exatos.
        </p>
      </div>

      {/* Passo 1: Arrastar Bookmarklet */}
      <div className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-4 text-xs">
        <p className="font-semibold text-stone-800">
          1. Arraste este botão para a barra de favoritos do Chrome (se já
          tinha o antigo, substitua por esta versão atualizada):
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
          2. Abra a página principal do seu curso no{" "}
          <strong>Gran Cursos</strong> e clique no favorito{" "}
          <strong>Capturar Aulas → AprovaIA</strong>. Aguarde o aviso verde no
          canto superior direito (leva ~3 segundos para ler todas as
          disciplinas).
        </p>
      </div>

      {/* Passo 3: Colar JSON capturado */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-stone-800">
          3. Cole aqui (Ctrl+V) o JSON capturado para a IA vincular cada aula ao
          tópico correspondente do seu plano:
        </label>
        <textarea
          rows={4}
          value={capturedRaw}
          onChange={(e) => setCapturedRaw(e.target.value)}
          placeholder='[{"title": "1 Arquitetura de Computadores — Fundamentos de Hardware", "url": "https://www.grancursosonline.com.br/aluno/aula-pdf/curso/codigo/.../a/...", "materialType": "PDF"}]'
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
