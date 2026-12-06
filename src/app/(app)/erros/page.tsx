import { ModuleStub } from "@/components/module-stub";

export default function ErrosPage() {
  return (
    <ModuleStub
      sprintDay="Dia 6 da Sprint"
      title="Caderno de Erros & Revisão Espaçada (24h / 7d / 30d)"
      description="Log de auditoria das suas lacunas, separando falhas com penalidade (-1) de itens em branco, com fila automática de revisão no Bloco C."
      capabilities={[
        "Separação explícita entre ERREI_COM_PENALIDADE e BRANCO_OU_DUVIDA + causa raiz (Base, Literalidade ou Atenção).",
        "Registro enxuto de Veneno da Assertiva e Regra de Ouro (máximo 3 linhas).",
        "Fila vencida do dia (next_review_at <= now()) acionando a RPC advance_error_review.",
        "Transição automática 24H -> 7D -> 30D -> ARCHIVED ao acertar, ou reset para 24H ao errar.",
      ]}
    />
  );
}
