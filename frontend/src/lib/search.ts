// Texto preparado para buscar sin tildes ni mayúsculas: "Proteína" -> "proteina"
export function searchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// ¿Contiene `text` todas las palabras de `query`? (en cualquier orden)
export function matchesSearch(text: string, query: string): boolean {
  const haystack = searchText(text);
  return searchText(query)
    .split(" ")
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}
