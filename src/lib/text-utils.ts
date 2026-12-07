/**
 * Normaliza texto removendo acentos, espaços duplicados e convertendo para minúsculas.
 */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Chave composta determinística para deduplicação de tópicos (disciplina + tópico).
 */
export function buildTopicDedupeKey(discipline: string, topic: string): string {
  return `${normalizeText(discipline)}::${normalizeText(topic)}`;
}
