import { ModuleStub } from "@/components/module-stub";

export default function DiscursivaPage() {
  return (
    <ModuleStub
      sprintDay="Dia 6 da Sprint"
      title="Arena Discursiva & Caso Rápido"
      description="Treino objetivo de estudo de caso / parecer técnico com cronômetro de 45 minutos, contador de até 30 linhas e espelho de correção por quesito."
      capabilities={[
        "Geração ou importação de casos práticos interdisciplinares ([PONTE INTERDISCIPLINAR]).",
        "Editor cronometrado (45 min) com contador em tempo real de linhas (limite 30 linhas).",
        "Espelho de correção objetivo por quesito + avaliação crítica via Tier 3 ou Google AI Pro.",
      ]}
    />
  );
}
