import { ModuleStub } from "@/components/module-stub";

export default function DesempenhoPage() {
  return (
    <ModuleStub
      sprintDay="Dia 7 da Sprint"
      title="Painel de Métricas, Rebalanceamento & Tokens"
      description="Acompanhamento real de eficiência na prova (sem métricas de vaidade) combinado com telemetria do Roteador Inteligente de Modelos."
      capabilities={[
        "Taxa de Acerto Líquido, Índice de Contaminação por Erro (Erradas / Marcadas) e Taxa de Brancos Calibrada.",
        "Cobertura Validada do Edital (% de tópicos em VERDE / VALIDADO).",
        "Rebalanceamento semanal automático aos domingos priorizando disciplinas no Vermelho.",
        "Monitor de Consumo e Economia de Tokens via ai_usage_logs (Cache Hits + Modo Google AI Pro).",
      ]}
    />
  );
}
