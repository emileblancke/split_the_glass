/** Maakt van een getypt ID of een geplakte vriendenlink de kale code. */
export function normalizeCode(input: string): string {
  const code = input.split("/vriend/").at(-1) ?? ""
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "")
}

export function formatCode(code: string): string {
  return code.replace(/^(.{4})(.+)$/, "$1-$2")
}
