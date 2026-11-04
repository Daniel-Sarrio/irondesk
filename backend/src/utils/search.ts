// Prepara un texto para buscar sin tener en cuenta mayúsculas, tildes ni
// símbolos: "Álvarez-Peña" -> "alvarezpena", "600 00 00 01" -> "600000001".
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD") // separa cada letra de su tilde: "á" -> "a" + "´"
    .replace(/[̀-ͯ]/g, "") // quita las tildes, diéresis, la virgulilla de la ñ...
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ""); // quita espacios, guiones, puntos, apóstrofos...
}
