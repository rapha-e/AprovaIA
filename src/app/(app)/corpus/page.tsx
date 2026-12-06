import { ModuleStub } from "@/components/module-stub";

export default function CorpusPage() {
  return (
    <ModuleStub
      sprintDay="Dia 3 da Sprint"
      title="Corpus de Provas & DNA da Banca"
      description="Ingestão de provas anteriores com gabarito definitivo para mapear o 80/20 de incidência e extrair a assinatura sintática da organizadora."
      capabilities={[
        "Upload/cola de questões anteriores + gabarito oficial com revisão rápida antes de salvar no corpus.",
        "Cálculo de incidência real por disciplina e tópico no edital verticalizado.",
        "Geração/importação do banca_dna_profiles (fontes primárias, padrões de pegadinha e estilo de enunciado).",
        "Fornecimento de até 3 exemplos reais (few-shot podado) para calibrar as micro-baterias pós-estudo.",
      ]}
    />
  );
}
