"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Check,
  Clock,
  Copy,
  Globe,
  Link2,
  Sparkles,
} from "lucide-react";

/**
 * Bookmarklet Universal V4 — Captura inteligente de aulas com 0 tokens de IA:
 *
 * 1) MODO NATIVO GRAN CURSOS (grancursosonline.com.br):
 *    Consulta a API interna autenticada do aluno (jornada-aluno-api) e captura 100% das
 *    disciplinas, módulos, videoaulas com duração exata (_tempo_duracao), PDFs com estimativa
 *    por páginas, ordem oficial e status visualizado.
 *
 * 2) MODO UNIVERSAL (Estratégia, Direção, QConcursos, Hotmart, Kiwify, Udemy, YouTube, etc.):
 *    Varre inteligentemente a página aberta do curso, identifica links de videoaulas e PDFs,
 *    extrai títulos reais, módulos/disciplinas do contexto, tempos (hh:mm:ss, mm:ss, Xmin)
 *    e status de conclusão, gerando o mesmo JSON compatível com /api/courses/sync.
 */
const EXTRACTOR_SCRIPT = `(async()=>{
const toast=(t,bg)=>{let d=document.getElementById('aprovaia-toast');if(!d){d=document.createElement('div');d.id='aprovaia-toast';Object.assign(d.style,{position:'fixed',top:'16px',right:'16px',zIndex:999999,padding:'12px 16px',borderRadius:'12px',color:'#fff',fontFamily:'sans-serif',fontSize:'13px',fontWeight:'600',boxShadow:'0 10px 30px rgba(0,0,0,.25)',maxWidth:'420px',lineHeight:'1.4'});document.body.appendChild(d);}d.style.background=bg||'#166534';d.textContent=t;};
const copyOut=(arr,label)=>{if(!arr.length){toast('⚠️ Nenhuma aula encontrada nesta página. Abra a lista de aulas/módulos do curso e tente novamente.','#b45309');return;}const json=JSON.stringify(arr);const msg='✅ '+arr.length+' aulas capturadas ('+label+')! Volte ao AprovaIA e dê Ctrl+V.';toast(msg,'#166534');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).catch(()=>prompt(msg,json));}else{prompt(msg,json);}setTimeout(()=>{const d=document.getElementById('aprovaia-toast');if(d)d.remove();},9500);};
const host=location.hostname.toLowerCase();
try{
if(host.includes('grancursosonline.com.br')){
const linkEl=document.querySelector('a[href*="/codigo/"]');
const m=linkEl&&linkEl.href.match(/\\/codigo\\/([^\\/]+)/);
if(!m||!m[1]){toast('Abra a tela principal do curso no Gran Cursos antes de clicar.','#b91c1c');return;}
const cod=m[1];
const base='https://jornada-aluno-api.grancursosonline.com.br/curso/conteudo/aula/codigo/'+cod;
const get=async u=>{const r=await fetch(u,{credentials:'include'});if(!r.ok)return[];const j=await r.json();return Array.isArray(j)?j:(j.data||j.itens||[]);};
toast('⏳ AprovaIA (Gran Nativo): lendo todas as disciplinas, durações e PDFs...','#1e40af');
const out=[];const seen=new Set();const discsSeen=new Set();let order=0;
for(const tipo of ['video','pdf']){
const discs=await get(base+'/tipo/'+tipo+'?audiobooks=true');
for(const d of discs){
const dName=(d.nome||d.st_nome||'Geral').trim();discsSeen.add(dName);
toast('⏳ Gran Nativo · '+tipo.toUpperCase()+': '+dName+'...','#1e40af');
const blocos=await get(base+'/tipo/'+tipo+'/disciplina/'+d.id+'?audiobooks=true&pag=1&limit=100');
for(const b of blocos){
const bTitle=(b.desc||'').replace(/\\s+/g,' ').trim();
const itens=await get(base+'/tipo/'+tipo+'/disciplina/'+d.id+'/conteudo/'+b.id+'?audiobooks=true&pag=1&limit=200');
for(const it of itens){
if(tipo==='video'){
if(!it.id_video)continue;
const url='https://www.grancursosonline.com.br/aluno/curso/video/codigo/'+cod+'/v/'+encodeURIComponent(it.id_video);
if(seen.has(url))continue;seen.add(url);order++;
const dur=Number(it._tempo_duracao||0);
out.push({title:((it.st_titulo_novo||bTitle||'Videoaula')+(it.professor?' — '+it.professor:'')).replace(/\\s+/g,' ').trim().slice(0,180),url,disciplineName:dName,moduleTitle:bTitle.slice(0,160),materialType:'VIDEO',durationSeconds:dur>0?dur:1200,sortOrder:order,completed:Boolean(it.visualizado)});
}else{
if(!it.id_aula_pdf)continue;
const url='https://www.grancursosonline.com.br/aluno/aula-pdf/curso/codigo/'+cod+'/a/'+encodeURIComponent(it.id_aula_pdf);
if(seen.has(url))continue;seen.add(url);order++;
const pages=Number(it.nr_paginas||30);
const estSec=Math.min(7200,Math.max(1200,Math.round(pages*45)));
out.push({title:((it.st_titulo||bTitle||'PDF')+(it.nr_paginas?' ('+it.nr_paginas+' pág.)':'')).replace(/\\s+/g,' ').trim().slice(0,180),url,disciplineName:dName,moduleTitle:bTitle.slice(0,160),materialType:'PDF',durationSeconds:estSec,sortOrder:order,completed:Boolean(it.visualizado)});
}}}}}
copyOut(out,'Gran Nativo · '+discsSeen.size+' disciplinas');
return;
}
toast('⏳ AprovaIA (Modo Universal): analisando aulas, durações e PDFs desta página...','#1e40af');
const parseDur=s=>{if(!s)return 0;const t=String(s);let m=t.match(/\\b(\\d{1,2}):(\\d{2}):(\\d{2})\\b/);if(m)return(+m[1])*3600+(+m[2])*60+(+m[3]);m=t.match(/\\b(\\d{1,3}):(\\d{2})\\b/);if(m)return(+m[1])*60+(+m[2]);m=t.match(/(\\d{1,2})\\s*h(?:oras?)?\\s*(\\d{1,2})\\s*m/i);if(m)return(+m[1])*3600+(+m[2])*60;m=t.match(/(\\d{1,3})\\s*(?:min(?:utos?)?|m\\b)/i);if(m&&(+m[1])>=2&&(+m[1])<=300)return(+m[1])*60;return 0;};
const clean=s=>String(s||'').replace(/\\s+/g,' ').trim();
const isNoise=(href,txt)=>{if(!href||href.startsWith('#')||href.startsWith('javascript:')||href.startsWith('mailto:')||href.startsWith('tel:'))return true;const l=(href+' '+txt).toLowerCase();if(/(login|logout|sair|cadastro|suporte|ajuda|privacidade|termos|politica|cookie|whatsapp|instagram|facebook|twitter|linkedin|tiktok|carrinho|checkout|planos|assinatura|perfil|configurac)/.test(l))return true;if(txt.length<4)return true;return false;};
const isLesson=(href,txt)=>{const l=(href+' '+txt).toLowerCase();return /(aula|video|curso|modulo|lesson|watch\\?v=|\\/pdf|\\.pdf|apostila|capitulo|conteudo|player|material|lecture|class|topic|disciplina|bloco|parte\\s*\\d|ep\\.?\\s*\\d|m[oó]dulo)/.test(l)||parseDur(txt)>0;};
const findHeading=el=>{let cur=el.parentElement;for(let i=0;i<6&&cur&&cur!==document.body;i++){const h=cur.querySelector('h1,h2,h3,h4,[class*="module"],[class*="disciplin"],[class*="section"],[class*="chapter"]');if(h&&h!==el&&!el.contains(h)){const t=clean(h.textContent);if(t.length>=3&&t.length<=120)return t;}cur=cur.parentElement;}return '';};
const isDone=el=>{const box=el.closest('li,article,tr,div');if(!box)return false;if(box.querySelector('input[type="checkbox"]:checked'))return true;const cls=(box.className||'')+' '+(el.className||'');return /(completed|concluid|assistid|watched|done|checked)/i.test(String(cls));};
const defaultDisc=clean(document.title.split(/[|\\-–]/)[0]||'Curso').slice(0,100)||'Geral';
const collect=(root,strict)=>{const anchors=Array.from(root.querySelectorAll('a[href]'));const items=[];const seen=new Set();let order=0;for(const a of anchors){let abs='';try{abs=new URL(a.getAttribute('href'),location.href).href;}catch{continue;}if(!/^https?:\\/\\//i.test(abs))continue;const rawTxt=clean(a.innerText||a.textContent||a.getAttribute('title')||a.getAttribute('aria-label')||'');if(isNoise(abs,rawTxt))continue;if(strict&&!isLesson(abs,rawTxt))continue;if(seen.has(abs))continue;seen.add(abs);order++;const parentTxt=clean((a.parentElement&&a.parentElement.innerText)||'');const dur=parseDur(rawTxt)||parseDur(parentTxt);const isPdf=/\\.pdf(\\?|$)|\\/pdf\\b/i.test(abs)||/\\b(pdf|apostila|livro\\s+eletr[oô]nico|slides?|resumo\\s+escrito)\\b/i.test(rawTxt);const title=rawTxt.replace(/\\b\\d{1,2}:\\d{2}(?::\\d{2})?\\b/g,'').replace(/\\s+/g,' ').trim().slice(0,180)||rawTxt.slice(0,180);const mod=findHeading(a);items.push({title,url:abs,disciplineName:(mod||defaultDisc).slice(0,120),moduleTitle:(mod||'').slice(0,160),materialType:isPdf?'PDF':'VIDEO',durationSeconds:dur>0?dur:(isPdf?2400:1800),sortOrder:order,completed:isDone(a)});}return items;};
const mainRoot=document.querySelector('main,[role="main"],#content,.content')||document.body;
let out=collect(mainRoot,true);
if(out.length<2)out=collect(document.body,true);
if(out.length<2)out=collect(mainRoot,false).slice(0,250);
const siteLabel=host.replace(/^www\\./,'');
copyOut(out,'Modo Universal · '+siteLabel);
}catch(e){toast('❌ Erro ao capturar aulas: '+e.message,'#b91c1c');}
})();`.replace(/\n/g, "");

const BOOKMARKLET_HREF = `javascript:${encodeURIComponent(EXTRACTOR_SCRIPT)}`;

function inferProviderFromLessons(lessons: unknown[], fallback: string): string {
  const first = lessons[0] as { url?: unknown } | undefined;
  const url = typeof first?.url === "string" ? first.url.toLowerCase() : "";
  if (url.includes("grancursosonline.com")) return "Gran Cursos";
  if (url.includes("estrategiaconcursos.com")) return "Estratégia Concursos";
  if (url.includes("direcaoconcursos.com")) return "Direção Concursos";
  if (url.includes("qconcursos.com")) return "QConcursos";
  if (url.includes("hotmart.com")) return "Hotmart";
  if (url.includes("kiwify.com")) return "Kiwify";
  if (url.includes("udemy.com")) return "Udemy";
  if (url.includes("youtube.com") || url.includes("youtu.be")) return "YouTube";
  if (fallback.trim()) return fallback.trim();
  try {
    if (url) return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    // ignore
  }
  return "Cursinho";
}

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
            : "Cole exatamente o JSON copiado pelo Bookmarklet Universal.",
      });
      return;
    }

    const detectedProvider = inferProviderFromLessons(parsed, providerName);

    setLoading(true);
    try {
      const res = await fetch("/api/courses/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          providerName: detectedProvider,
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
        text: `Sincronização concluída (${detectedProvider} · 0 tokens de IA)! ${data.videosCount} videoaulas + ${data.pdfsCount} PDFs importados (${data.totalHours}h de curso) prontos para a Playlist do Dia.`,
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
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-indigo-900">
            <Link2 className="h-4 w-4 text-indigo-700" />
            <h3 className="text-sm font-bold">
              Bookmarklet Universal V4 — Gran Cursos &amp; Qualquer Cursinho
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100/90 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-900 ring-1 ring-indigo-200">
              <Globe className="h-3 w-3" />
              Universal + Gran Nativo
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <Clock className="h-3 w-3" />
              0 Tokens de IA
            </span>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-stone-600">
          Funciona em <strong>qualquer plataforma onde você tenha assinatura</strong>:
          no <strong>Gran Cursos</strong> usa captura nativa completa (100% das
          disciplinas, duração exata e PDFs via API); no{" "}
          <strong>
            Estratégia, Direção, QConcursos, Hotmart, Kiwify, Udemy ou YouTube
          </strong>{" "}
          ativa automaticamente o <strong>Modo Universal</strong> e extrai
          títulos, links e durações exibidas na página.
        </p>
      </div>

      {/* Passo 1 */}
      <div className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-4 text-xs">
        <p className="font-semibold text-stone-800">
          1. Arraste este botão V4 para a barra de favoritos (substitua versões
          anteriores):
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
            <span>Sincronizar Curso → AprovaIA</span>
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
        <div className="space-y-1 text-[11px] text-stone-500">
          <p>
            <strong>2. No Gran Cursos:</strong> abra a tela principal do curso e
            clique no favorito. Em ~5 segundos todas as disciplinas, vídeos e
            PDFs são capturados automaticamente.
          </p>
          <p>
            <strong>2. Em outros cursinhos (Estratégia, Direção, Hotmart, YouTube...):</strong>{" "}
            abra a página com a lista de aulas (expanda os módulos visíveis, se
            houver) e clique no mesmo favorito.
          </p>
        </div>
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
          placeholder='[{"title": "Aula 01 — Direito Constitucional", "url": "https://...", "durationSeconds": 1800, "materialType": "VIDEO"}]'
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
