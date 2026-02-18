/**
 * Extracts and strips <think> blocks from model output.
 * Returns the visible response and any thinking content separately.
 */

const THINK_REGEX = /<think>([\s\S]*?)<\/think>/g;
const OPEN_THINK_REGEX = /<think>([\s\S]*)$/;

export function parseThinkingResponse(raw: string): {
  visible: string;
  thinking: string;
} {
  let thinking = "";
  let visible = raw;

  // Extract complete <think>...</think> blocks
  const completeMatches = raw.matchAll(THINK_REGEX);
  for (const match of completeMatches) {
    thinking += match[1].trim() + "\n";
  }
  visible = visible.replace(THINK_REGEX, "").trim();

  // Handle unclosed <think> block (still streaming)
  const openMatch = visible.match(OPEN_THINK_REGEX);
  if (openMatch) {
    thinking += openMatch[1].trim();
    visible = visible.replace(OPEN_THINK_REGEX, "").trim();
  }

  return {
    visible,
    thinking: thinking.trim(),
  };
}

export function stripThinkBlocks(text: string): string {
  return text.replace(THINK_REGEX, "").trim();
}
