"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Compass,
  Cpu,
  FileSearch,
  Flame,
  Headphones,
  HelpCircle,
  LayoutDashboard,
  PenTool,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";

type CategoryId = "todos" | "execucao" | "estrategia" | "sistema";

interface ModuleGuide {
  id: string;
  title: string;
  route: string;
  category: Exclude<CategoryId, "todos">;
  badge: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  steps: string[];
  proTip: string;
}

const MODULES: ModuleGuide[] = [
  {
    id: "onboarding",
    title: "1. Plano, Edital & Sincronização do Curso",
    route: "/onboarding",
    category: "sistema",
    badge: "Setup Inicial",
    summary:
      "Configure seu concurso, banca, meta diária (50/30/20), importe o edital em PDF/texto e sincronize aulas e PDFs do Gran Cursos ou de qualquer outro cursinho via Bookmarklet Universal V4.",
    icon: Compass,
    steps: [
      "Crie seu plano definindo Cargo, Banca, Fator de Penalidade (ex.: 1.0 para Cebraspe) e Meta Diária (ex.: 180 min).",
      "Suba o PDF do edital (até 4 MB), cole o texto do conteúdo programático ou ative o Modo Pré-Edital.",
      "Arraste o Bookmarklet Universal V4 para a barra de favoritos, abra seu curso (Gran, Estratégia, Direção, Hotmart, Kiwify, Udemy, YouTube...) e clique nele para capturar nomes, links, PDFs e durações.",
    ],
    proTip:
      "A sincronização pelo Bookmarklet Universal V4 é 100% determinística: no Gran Cursos usa a API nativa (100% das disciplinas) e em outros cursinhos lê a página aberta — sem pedir senha e gastando zero tokens de IA.",
  },
  {
    id: "dashboard",
    title: "2. Dashboard Executivo (Radar de Aprovação)",
    route: "/",
    category: "execucao",
    badge: "Página Inicial",
    summary:
      "Sua central de comando matinal: mostra a missão do dia, matérias escaladas no ciclo semanal, 4 KPIs reais, termômetro do edital e revisões pendentes.",
    icon: LayoutDashboard,
    steps: [
      "Confira no topo as matérias previstas para hoje e quanto falta para bater sua meta diária.",
      "Acompanhe os 4 indicadores: Progresso do Dia, Ritmo dos Últimos 7 Dias, Taxa de Acerto Líquido e Previsão de Conclusão do Curso.",
      "Veja o Top 4 de tópicos urgentes em Vermelho/Amarelo e clique direto em 'Iniciar Ciclo de Hoje'.",
    ],
    proTip:
      "Comece todo dia pelo Dashboard por 30 segundos para alinhar o foco antes de abrir o cronômetro.",
  },
  {
    id: "hoje",
    title: "3. Hoje · Ciclo 50/30/20 & Playlist Automática",
    route: "/hoje",
    category: "execucao",
    badge: "Execução Diária",
    summary:
      "Onde você executa o estudo: cronômetro por bloco, playlist calculada automaticamente pela duração real das aulas, editor do Ciclo Semanal e Modo Resgate.",
    icon: Flame,
    steps: [
      "Escolha o bloco (A Específico 50%, B Básico 30% ou C Revisão 20%) e dê play no cronômetro.",
      "Siga a Playlist Automática do Dia: o sistema encaixa exatamente as videoaulas e PDFs que cabem no seu tempo planejado.",
      "Marque cada aula como concluída para atualizar na hora a previsão de término do curso.",
      "Em dias corridos, ative o Modo Resgate (ex.: 60 min) para manter a constância sem quebrar o ritmo.",
    ],
    proTip:
      "Edite o Ciclo Semanal (Seg–Dom) no domingo para definir quais disciplinas entram em cada dia da semana.",
  },
  {
    id: "edital",
    title: "4. Edital Verticalizado & Termômetro",
    route: "/edital",
    category: "estrategia",
    badge: "Mapa do Conteúdo",
    summary:
      "Visão completa de todas as disciplinas e tópicos do seu edital, com termômetro de domínio (Vermelho, Amarelo, Verde) e aulas vinculadas.",
    icon: BookOpen,
    steps: [
      "Filtre por disciplina ou cor do termômetro para localizar rapidamente gargalos.",
      "Acompanhe o status de cada tópico: Não Iniciado, Em Andamento, Revisar ou Validado.",
      "Use o botão de Deduplicação se importar mais de uma versão do edital.",
    ],
    proTip:
      "Um tópico só merece ficar Verde depois de validado em questões com acerto líquido consistente.",
  },
  {
    id: "hacker-banca",
    title: "5. Hacker da Banca (Dossiê em 9 Seções)",
    route: "/hacker-banca",
    category: "estrategia",
    badge: "Inteligência de Prova",
    summary:
      "Relatório estratégico completo sobre o perfil da sua banca: pesos por disciplina, padrões de resposta, pegadinhas clássicas, fontes de estudo e chute inteligente.",
    icon: Radar,
    steps: [
      "Gere o dossiê do seu plano ativo (fica salvo em cache no banco para consultas ilimitadas a custo zero).",
      "Revise o ranking de peso por disciplina para confirmar se seu tempo semanal está proporcional à prova.",
      "Estude a seção de Pegadinhas Comuns e Estratégias de Chute antes de fazer simulados.",
    ],
    proTip:
      "Releia a seção de 'Padrões de Resposta' e 'Checklist de Prova' na semana anterior ao simulado.",
  },
  {
    id: "corpus",
    title: "6. Corpus & DNA da Banca (Pareto 80/20)",
    route: "/corpus",
    category: "estrategia",
    badge: "Análise de Incidência",
    summary:
      "Identifique os 20% dos tópicos que concentram 80% das questões e extraia o DNA técnico diretamente de questões reais da sua banca.",
    icon: FileSearch,
    steps: [
      "Mapeie a incidência dos tópicos prioritários do edital.",
      "Cole enunciados reais de provas anteriores para a IA identificar gatilhos de pegadinha e nível de cobrança.",
    ],
    proTip:
      "Use o Corpus quando estiver em reta final (pós-edital) para priorizar o que realmente cai.",
  },
  {
    id: "bateria",
    title: "7. Micro-Bateria IA (Certo/Errado ou Múltipla Escolha)",
    route: "/bateria",
    category: "execucao",
    badge: "Validação Ativa",
    summary:
      "Gere baterias rápidas e direcionadas para o tópico que acabou de estudar, com cálculo real de Nota Líquida e envio em 1 clique para o Caderno de Erros.",
    icon: Target,
    steps: [
      "Selecione o tópico e escolha o formato: Certo/Errado (com opção de deixar Em Branco) ou Múltipla Escolha (A–E).",
      "Resolva as questões e confira a nota líquida já aplicando a penalidade da banca.",
      "Envie todas as questões erradas direto para o Caderno de Erros classificando a causa raiz.",
    ],
    proTip:
      "Baterias já geradas para o mesmo tópico são reaproveitadas via Cache-First com custo zero de tokens.",
  },
  {
    id: "erros",
    title: "8. Caderno de Erros (Repetição Espaçada 24h / 7d / 30d)",
    route: "/erros",
    category: "execucao",
    badge: "Memória de Longo Prazo",
    summary:
      "Transforme cada erro em ponto garantido na prova com revisões automáticas programadas para 24 horas, 7 dias e 30 dias.",
    icon: AlertTriangle,
    steps: [
      "Todo erro registra a Causa Raiz: Falta de Base, Pegadinha/Literalidade ou Atenção.",
      "Ao revisar um card vencido: se acertar, ele avança (24h → 7d → 30d → Dominado); se errar, volta para 24h.",
      "Reserve sempre o Bloco C (20% do dia) para zerar os cards vencidos.",
    ],
    proTip:
      "Zerar o Caderno de Erros vale mais pontos na prova do que assistir 2 horas extras de teoria nova.",
  },
  {
    id: "estudio",
    title: "9. Estúdio Multimídia (Mapa Mental, Stories, Áudio & Oral)",
    route: "/estudio",
    category: "execucao",
    badge: "Revisão Acelerada",
    summary:
      "Estude e revise qualquer tópico do edital em 4 formatos: Mapa Mental visual, Aula Clipe (Stories narrados), Resumo em Áudio (Podcast) e Treino Oral com microfone.",
    icon: Headphones,
    steps: [
      "Escolha um tópico do seu edital e selecione o formato desejado.",
      "Use o Mapa Mental para revisão visual rápida e a Aula Clipe ou Resumo em Áudio (pt-BR) para revisar longe da tela.",
      "No Treino Discursivo & Oral, explique o tema falando no microfone (ou digitando): a IA avalia seu domínio e permite enviar lacunas direto para o Caderno de Erros.",
    ],
    proTip:
      "Todos os Mapas, Clipes e Resumos em Áudio ficam salvos em cache no seu banco para você ouvir quantas vezes quiser sem custo extra.",
  },
  {
    id: "discursiva",
    title: "10. Arena Discursiva (30 Linhas · 45 Minutos)",
    route: "/discursiva",
    category: "estrategia",
    badge: "Redação Técnica",
    summary:
      "Simulador real de prova discursiva com geração de tema inédito, cronômetro de 45 minutos, estimador de 30 linhas e correção com espelho de nota (Tier 3).",
    icon: PenTool,
    steps: [
      "Gere um tema discursivo alinhado ao seu cargo e edital.",
      "Escreva acompanhando o contador de 30 linhas e o relógio de 45 minutos.",
      "Envie para correção e receba o espelho detalhado com pontuação técnica, estrutura e pontos de melhoria.",
    ],
    proTip:
      "Treine 1 discursiva por semana (sábado ou domingo) para automatizar estrutura, tempo e vocabulário técnico.",
  },
  {
    id: "desempenho",
    title: "11. Desempenho Real, Rebalanceamento & Tokens",
    route: "/desempenho",
    category: "sistema",
    badge: "Métricas & IA",
    summary:
      "Acompanhe apenas métricas que decidem aprovação (Acerto Líquido, Contaminação por Erro, Brancos e Cobertura), rebalanceie a semana com IA e monitore o uso de tokens.",
    icon: Activity,
    steps: [
      "Analise o Raio-X por Disciplina (ordenado das piores para as melhores matérias).",
      "Veja a Autópsia de Causas Raiz para saber se precisa reforçar teoria (Base) ou atenção/leitura (Pegadinha).",
      "No domingo, clique em 'Rebalancear Semana (Tier 2)' para a IA sugerir ajustes de minutos por matéria.",
      "Acompanhe no rodapé o Monitor de Tokens e a taxa de economia via Cache Hit (custo $0).",
    ],
    proTip:
      "Foque em manter Contaminação por Erro abaixo de 15% e Taxa de Acerto Líquido acima de 65%–70%.",
  },
];

const WEEKLY_ROUTINE = [
  {
    when: "Dia 0 (Setup único)",
    route: "/onboarding",
    routeLabel: "/onboarding",
    action:
      "Criar plano, subir PDF do edital e rodar o Bookmarklet Universal V4 no seu cursinho.",
  },
  {
    when: "Dia 0 (Estratégia)",
    route: "/hacker-banca",
    routeLabel: "/hacker-banca",
    action: "Gerar o Dossiê da Banca e conferir pesos e pegadinhas.",
  },
  {
    when: "Todo dia · Início",
    route: "/",
    routeLabel: "/ (Dashboard)",
    action:
      "Conferir a Missão do Dia, revisões vencidas e clicar em Iniciar Ciclo de Hoje.",
  },
  {
    when: "Todo dia · Blocos A e B",
    route: "/hoje",
    routeLabel: "/hoje",
    action:
      "Rodar o Timer 50/30/20, seguir a playlist do dia e marcar aulas concluídas.",
  },
  {
    when: "Após cada aula",
    route: "/bateria",
    routeLabel: "/bateria",
    action:
      "Fazer 1 Micro-Bateria do tópico estudado e enviar erros para o Caderno de Erros.",
  },
  {
    when: "Todo dia · Bloco C (20%)",
    route: "/erros",
    routeLabel: "/erros + /estudio",
    action:
      "Zerar revisões de 24h/7d/30d e revisar com Mapa Mental ou Resumo em Áudio.",
  },
  {
    when: "1x por semana (Sáb/Dom)",
    route: "/discursiva",
    routeLabel: "/discursiva",
    action: "Treinar 1 redação discursiva cronometrada (45 min / 30 linhas).",
  },
  {
    when: "Domingo (Fechamento)",
    route: "/desempenho",
    routeLabel: "/desempenho",
    action:
      "Analisar o Raio-X por disciplina e clicar em Rebalancear Semana.",
  },
];

const FAQS = [
  {
    q: "Como funciona a Regra 50/30/20 no AprovaIA?",
    a: "Ela divide sua meta diária em 3 blocos: 50% para Conhecimentos Específicos (maior peso na prova), 30% para Conhecimentos Básicos/Jurídicos e 20% obrigatórios para Revisão Ativa e Caderno de Erros. Você pode ajustar esses percentuais a qualquer momento em /onboarding.",
  },
  {
    q: "O que é o Modo Resgate e quando devo usar?",
    a: "Em dias de imprevisto (trabalho, cansaço, viagem), em vez de abandonar o estudo e quebrar a constância, você ativa o Modo Resgate em /hoje. O sistema comprime a meta para o essencial (ex.: 60 min: revisões vencidas + 1 bloco curto prioritário).",
  },
  {
    q: "Por que existe a Trava de Domingo?",
    a: "Um erro clássico de concurseiros é mudar o cronograma toda quarta-feira por ansiedade. Com a Trava de Domingo ativada, o foco de segunda a sábado é executar; os ajustes de rota acontecem no domingo com base nos dados reais da semana.",
  },
  {
    q: "Como o AprovaIA economiza tokens de Inteligência Artificial?",
    a: "O sistema usa um Roteador de 3 Tiers (modelo econômico para tarefas rápidas, intermediário para estratégia e avançado para correção discursiva) combinado com arquitetura Cache-First: baterias, dossiês da banca, mapas mentais e resumos em áudio ficam salvos no banco e são reutilizados a custo $0.",
  },
  {
    q: "O Bookmarklet Universal V4 funciona em qualquer cursinho e é seguro?",
    a: "Sim! No Gran Cursos ele usa o modo nativo (lê 100% das disciplinas, durações exatas e PDFs pela API interna da sua sessão). Em qualquer outro cursinho (Estratégia Concursos, Direção, QConcursos, Hotmart, Kiwify, Udemy, YouTube, etc.), ele ativa automaticamente o Modo Universal e captura os links de aulas, títulos e tempos exibidos na página aberta. Roda localmente no seu navegador e nunca coleta nem armazena senhas.",
  },
];

export function AjudaClient() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryId>("todos");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MODULES.filter((m) => {
      if (category !== "todos" && m.category !== category) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.badge.toLowerCase().includes(q) ||
        m.steps.some((s) => s.toLowerCase().includes(q)) ||
        m.proTip.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  return (
    <div className="space-y-8">
      {/* Cabeçalho Editorial */}
      <section className="rounded-3xl border border-[#E7E3DA] bg-white p-6 shadow-xs md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <HelpCircle className="h-3.5 w-3.5" />
              Manual Interativo & Tutorial Completo
            </span>
            <h1 className="mt-3 text-2xl font-bold italic tracking-tight text-[#1F1D1A] md:text-3xl">
              Como dominar o AprovaIA passo a passo
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#57524A]">
              Entenda cada tela da plataforma, como sincronizar seu cursinho,
              como funciona o ciclo 50/30/20 e qual rotina semanal seguir para
              transformar seu edital em aprovação.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-900"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Começar pelo Setup</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E3DA] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#1F1D1A] transition hover:bg-[#F1EEE7]"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-emerald-800" />
              <span>Voltar ao Dashboard</span>
            </Link>
          </div>
        </div>

        {/* Fluxo Rápido em 4 Passos */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "PASSO 1",
              title: "Configure & Sincronize",
              desc: "Suba o edital e conecte seu cursinho (V4) em /onboarding.",
              href: "/onboarding",
            },
            {
              step: "PASSO 2",
              title: "Estude no Ciclo 50/30/20",
              desc: "Execute a playlist automática e o timer diário em /hoje.",
              href: "/hoje",
            },
            {
              step: "PASSO 3",
              title: "Valide & Corrija Erros",
              desc: "Resolva Micro-Baterias e zere revisões 24h/7d/30d.",
              href: "/bateria",
            },
            {
              step: "PASSO 4",
              title: "Meça & Rebalanceie",
              desc: "Veja Nota Líquida e recalibre a semana no domingo.",
              href: "/desempenho",
            },
          ].map((item) => (
            <Link
              key={item.step}
              href={item.href}
              className="group rounded-2xl border border-[#E7E3DA] bg-[#FAF9F6] p-4 transition hover:border-emerald-300 hover:bg-emerald-50/40"
            >
              <span className="font-mono text-[10px] font-bold tracking-wider text-emerald-800">
                {item.step}
              </span>
              <p className="mt-1 flex items-center justify-between text-sm font-bold text-[#1F1D1A]">
                <span>{item.title}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#8A8377] transition group-hover:translate-x-0.5 group-hover:text-emerald-800" />
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#6B655C]">
                {item.desc}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Busca e Filtros de Módulos */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold italic text-[#1F1D1A]">
              Guia Completo de Todas as Funcionalidades (11 Módulos)
            </h2>
            <p className="text-xs text-[#6B655C]">
              Clique em &ldquo;Abrir tela&rdquo; em qualquer módulo para testar
              na prática.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A8377]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar funcionalidade, ex: áudio, erros..."
                className="w-64 rounded-xl border border-[#E7E3DA] bg-white py-2 pl-8 pr-3 text-xs text-[#1F1D1A] placeholder:text-[#8A8377] focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="flex rounded-xl border border-[#E7E3DA] bg-white p-1 text-xs">
              {(
                [
                  { id: "todos", label: "Todos" },
                  { id: "execucao", label: "Execução" },
                  { id: "estrategia", label: "Estratégia" },
                  { id: "sistema", label: "Setup & Métricas" },
                ] as { id: CategoryId; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    category === tab.id
                      ? "bg-emerald-800 text-white"
                      : "text-[#57524A] hover:text-[#1F1D1A]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Lista de Cards dos Módulos */}
        {filteredModules.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E3DA] bg-white p-8 text-center text-sm text-[#6B655C]">
            Nenhuma funcionalidade encontrada para &ldquo;{search}&rdquo;. Tente
            outro termo ou limpe o filtro.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E7E3DA] bg-white p-5 shadow-xs transition hover:border-emerald-200"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/70">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                            {mod.badge} · {mod.route}
                          </span>
                          <h3 className="text-sm font-bold text-[#1F1D1A]">
                            {mod.title}
                          </h3>
                        </div>
                      </div>
                      <Link
                        href={mod.route}
                        className="shrink-0 rounded-lg border border-[#E7E3DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-800 hover:text-white"
                      >
                        Abrir tela →
                      </Link>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#57524A]">
                      {mod.summary}
                    </p>

                    <ul className="mt-3 space-y-1.5">
                      {mod.steps.map((step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs text-[#3D3A34]"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 rounded-xl border border-amber-200/70 bg-amber-50/60 px-3 py-2 text-[11px] text-amber-950">
                    <strong className="font-semibold">Dica de Ouro:</strong>{" "}
                    {mod.proTip}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Roteiro Prático Semanal */}
      <section className="overflow-hidden rounded-2xl border border-[#E7E3DA] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E7E3DA] bg-[#FAF9F6] px-5 py-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-800" />
            <h2 className="text-sm font-bold text-[#1F1D1A]">
              Roteiro Prático — Como Usar o AprovaIA na Semana
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[#6B655C]">
            Rotina Recomendada
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E3DA] bg-[#F5F3EE] text-[11px] uppercase text-[#6B655C]">
              <tr>
                <th className="px-5 py-2.5">Momento</th>
                <th className="px-5 py-2.5">Tela</th>
                <th className="px-5 py-2.5">Ação Prática</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E3DA]">
              {WEEKLY_ROUTINE.map((row) => (
                <tr key={row.when} className="hover:bg-[#FAF9F6]">
                  <td className="whitespace-nowrap px-5 py-3 font-semibold text-[#1F1D1A]">
                    {row.when}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3">
                    <Link
                      href={row.route}
                      className="font-mono text-[11px] font-semibold text-emerald-800 hover:underline"
                    >
                      {row.routeLabel}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-[#57524A]">{row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Perguntas Frequentes (FAQ) + Arquitetura de IA */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 rounded-2xl border border-[#E7E3DA] bg-white p-5 shadow-xs lg:col-span-8">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-emerald-800" />
            <h2 className="text-sm font-bold text-[#1F1D1A]">
              Perguntas Frequentes (FAQ)
            </h2>
          </div>

          <div className="divide-y divide-[#E7E3DA] rounded-xl border border-[#E7E3DA]">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="bg-white first:rounded-t-xl last:rounded-b-xl">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-xs font-semibold text-[#1F1D1A] hover:bg-[#FAF9F6]"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#8A8377] transition-transform ${
                        isOpen ? "rotate-180 text-emerald-800" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[#E7E3DA] bg-[#FAF9F6] px-4 py-3 text-xs leading-relaxed text-[#57524A]">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#E7E3DA] bg-white p-5 shadow-xs lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-800" />
              <h2 className="text-sm font-bold text-[#1F1D1A]">
                Motor de IA & Segurança
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#57524A]">
              O AprovaIA combina <strong>3 níveis de modelos IA</strong>{" "}
              (econômico, estratégico e avançado) com{" "}
              <strong>Cache-First</strong> no banco de dados para entregar
              velocidade máxima e custo mínimo.
            </p>
            <div className="space-y-2 text-xs">
              <div className="flex items-start gap-2 rounded-xl bg-[#FAF9F6] p-3 ring-1 ring-[#E7E3DA]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <p className="font-semibold text-[#1F1D1A]">
                    Isolamento por Conta (RLS)
                  </p>
                  <p className="text-[11px] text-[#6B655C]">
                    Seus planos, aulas, simulados e erros são privados e
                    acessíveis apenas pela sua conta.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-[#FAF9F6] p-3 ring-1 ring-[#E7E3DA]">
                <Activity className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <p className="font-semibold text-[#1F1D1A]">
                    Transparência de Tokens
                  </p>
                  <p className="text-[11px] text-[#6B655C]">
                    Veja cada chamada, taxa de Cache Hit e custo estimado em{" "}
                    <Link
                      href="/desempenho"
                      className="font-semibold text-emerald-800 underline"
                    >
                      /desempenho
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Link
            href="/hoje"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-900"
          >
            <Flame className="h-4 w-4" />
            <span>Ir para o Estudo de Hoje</span>
          </Link>
        </section>
      </div>
    </div>
  );
}
