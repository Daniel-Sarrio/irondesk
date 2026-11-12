// Prepara un texto para buscar sin tener en cuenta mayúsculas, tildes ni
// símbolos: "Álvarez-Peña" -> "alvarezpena", "600 00 00 01" -> "600000001".
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD") // separa cada letra de su tilde: "á" -> "a" + "´"
    .replace(/[̀-ͯ]/g, "") // quita las tildes, diéresis, la virgulilla de la ñ...
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ""); // quita espacios, guiones, puntos, apóstrofos...
}

// Palabras de una búsqueda ya preparadas: "  Lucía  García " -> ["lucia", "garcia"]
export function searchWords(q: string | undefined): string[] {
  return (q ?? "").split(/\s+/).map(normalizeForSearch).filter(Boolean);
}

type SearchableClient = {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dni: string | null;
  memberNumber: number;
};

// Cada palabra debe aparecer en nombre, apellidos, email, teléfono o DNI,
// o ser el nº de socio. Sin palabras, coinciden todos.
export function clientMatches(client: SearchableClient, words: string[]): boolean {
  const fields = [client.firstName, client.lastName, client.email, client.phone, client.dni]
    .filter((value): value is string => value !== null)
    .map(normalizeForSearch);
  return words.every((word) => fields.some((field) => field.includes(word)) || String(client.memberNumber) === word);
}
