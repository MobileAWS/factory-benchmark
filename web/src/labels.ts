/**
 * Parses a raw comma-separated labels string (as typed into a text input)
 * into a clean array of labels: each piece is trimmed, and empty entries
 * (from blank input, leading/trailing commas, or double commas) are dropped.
 *
 * e.g. 'a, b,, c ' -> ['a', 'b', 'c']
 */
export function parseLabels(input: string): string[] {
  return input
    .split(",")
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0);
}
