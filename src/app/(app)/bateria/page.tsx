import { ModuleStub } from "@/components/module-stub";

export default function BateriaPage() {
  return (
    <ModuleStub
      sprintDay="Dia 5 da Sprint"
      title="Micro-Baterias IA & Termômetro Semafórico"
      description="Validação de fixação pós-bloco (5 a 10 questões inéditas no padrão da banca) com cálculo imediato de Nota Líquida e atualização automática do termômetro."
      capabilities={[
        "Cache-First em generated_questions para evitar regeneração desnecessária de questões.",
        "Botões Certo, Errado e Deixar em Branco calibrados pelo penalty_factor da banca.",
        "Atualização automática do termômetro do tópico (VERDE >= 80%, AMARELO 60–79%, VERMELHO < 60%).",
        "Envio automático de erros e dúvidas para o Caderno de Erros com Veneno da Assertiva e Regra de Ouro.",
      ]}
    />
  );
}
