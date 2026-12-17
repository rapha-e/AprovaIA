/**
 * Integração direta com o Gran Questões (questoes.grancursosonline.com.br):
 * 1) URLs de atalho rápido (Questões sem anuladas/desatualizadas, Simulados, Discursivas, Raio-X).
 * 2) Bookmarklet de Captura de Erro (1 clique na questão errada no Gran Questões -> Caderno de Erros 24h/7d/30d).
 */

export type GranQuestoesTab =
  | "questoes"
  | "simulados"
  | "discursivas"
  | "raio-x";

export function buildGranQuestoesUrl(
  tab: GranQuestoesTab = "questoes",
  searchQuery?: string
): string {
  const base = "https://questoes.grancursosonline.com.br/aluno";

  if (tab === "simulados") return `${base}/simulados`;
  if (tab === "discursivas") return `${base}/discursivas`;
  if (tab === "raio-x") return `${base}/raio-x`;

  const params = new URLSearchParams({
    desatualizada: "0",
    anulada: "0",
  });
  const cleanQuery = searchQuery?.trim();
  if (cleanQuery) {
    params.set("pesquisa", cleanQuery.slice(0, 120));
  }
  return `${base}/filtro/concursos?${params.toString()}`;
}

export const GRAN_ERROR_BOOKMARKLET_SCRIPT = `(()=>{
const toast=(t,bg)=>{let d=document.getElementById('aprovaia-err-toast');if(!d){d=document.createElement('div');d.id='aprovaia-err-toast';Object.assign(d.style,{position:'fixed',top:'16px',right:'16px',zIndex:999999,padding:'12px 16px',borderRadius:'12px',color:'#fff',fontFamily:'sans-serif',fontSize:'13px',fontWeight:'600',boxShadow:'0 10px 30px rgba(0,0,0,.25)',maxWidth:'420px',lineHeight:'1.4'});document.body.appendChild(d);}d.style.background=bg||'#166534';d.textContent=t;};
const clean=s=>String(s||'').replace(/\\s+/g,' ').trim();
try{
const txt=document.body.innerText||'';
const qCodeMatch=txt.match(/\\b(Q\\d{5,9})\\b/);
const questionCode=qCodeMatch?qCodeMatch[1]:'';
let discipline='';
const discEl=document.querySelector('[class*="disciplina"],[class*="assunto"],a[href*="/disciplinas/"],a[href*="/filtro/"]');
if(discEl)discipline=clean(discEl.textContent).slice(0,100);
if(!discipline&&questionCode){
const lineMatch=txt.match(new RegExp(questionCode+'\\\\s+([^\\\\n]{3,90})'));
if(lineMatch)discipline=clean(lineMatch[1]);
}
const bancaMatch=txt.match(/Banca:\\s*([^\\n|]{2,80})/i);
const banca=bancaMatch?clean(bancaMatch[1]):'';
const anoMatch=txt.match(/Ano:\\s*(20\\d{2}|19\\d{2})/i);
const ano=anoMatch?anoMatch[1]:'';
const sel=clean(window.getSelection?window.getSelection().toString():'');
let statement=sel;
if(!statement){
const cand=document.querySelector('[class*="enunciado"],[class*="statement"],[class*="question-body"],article p,.ds-question__body');
if(cand)statement=clean(cand.innerText||cand.textContent);
}
if(!statement&&questionCode){
const idx=txt.indexOf(questionCode);
statement=clean(txt.slice(idx,idx+900));
}
if(!statement){
toast('⚠️ Selecione o texto da questão com o mouse e clique novamente no favorito.','#b45309');
return;
}
const payload={
source:'gran_questoes',
questionCode,
discipline:discipline||'Geral',
banca,
ano,
url:location.href,
statement:statement.slice(0,900)
};
const json=JSON.stringify(payload);
const msg='✅ Questão '+(questionCode||'')+' capturada! Volte em /erros no AprovaIA e clique em Colar Erro do Gran.';
toast(msg,'#166534');
if(navigator.clipboard&&navigator.clipboard.writeText){
navigator.clipboard.writeText(json).catch(()=>prompt(msg,json));
}else{
prompt(msg,json);
}
setTimeout(()=>{const d=document.getElementById('aprovaia-err-toast');if(d)d.remove();},8500);
}catch(e){
toast('❌ Erro ao capturar questão: '+e.message,'#b91c1c');
}
})();`.replace(/\n/g, "");

export const GRAN_ERROR_BOOKMARKLET_HREF = `javascript:${encodeURIComponent(
  GRAN_ERROR_BOOKMARKLET_SCRIPT
)}`;

export interface ParsedGranErrorPayload {
  discipline: string;
  poisonAssertion: string;
  goldenRule: string;
  questionCode?: string;
}

export function parseGranCapturedError(
  rawInput: string
): { data?: ParsedGranErrorPayload; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { error: "Cole o JSON copiado pelo favorito do Gran Questões." };
  }

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const statement = String(parsed.statement ?? "").trim();
    if (!statement) {
      return { error: "O JSON não contém o enunciado (statement) da questão." };
    }
    const questionCode = String(parsed.questionCode ?? "").trim();
    const banca = String(parsed.banca ?? "").trim();
    const ano = String(parsed.ano ?? "").trim();
    const discipline = String(parsed.discipline ?? "").trim() || "Geral";
    const metaPrefix = [questionCode, banca, ano].filter(Boolean).join(" · ");

    return {
      data: {
        discipline,
        questionCode: questionCode || undefined,
        poisonAssertion: metaPrefix
          ? `[${metaPrefix}] ${statement}`
          : statement,
        goldenRule:
          "Escreva aqui a regra de ouro / correção exata para nunca mais errar este item.",
      },
    };
  } catch {
    // Se o usuário colou apenas o enunciado em texto puro, aceita também com elegância!
    return {
      data: {
        discipline: "",
        poisonAssertion: trimmed.slice(0, 900),
        goldenRule: "",
      },
    };
  }
}
