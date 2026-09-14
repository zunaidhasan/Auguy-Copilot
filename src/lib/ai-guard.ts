import type { AiMessage, AiCitation } from '@/types';

/**
 * AI non-invention guard (V1 hard rule): every assistant message must be grounded.
 * `no_data` answers are allowed only with the standard refusal text.
 * The RAG context passed to the model is built ONLY from system records.
 */

export const NO_DATA_RESPONSE =
  "I could not find this in your portfolio records. I can only answer from system data — try rephrasing, or ask about a property, project, invoice, document or expense.";

const GROUNDED_MARKERS = ['per records', 'in your records', 'according to', 'on record', 'recorded'];

/**
 * Post-model validation: an assistant answer is accepted only if it is
 * either grounded with at least one citation, or the standard no-data refusal.
 * Anything else is replaced by the refusal — the UI can never show invented data.
 */
export function enforceGrounding(
  draft: Pick<AiMessage, 'content' | 'citations' | 'confidence'>,
): Pick<AiMessage, 'content' | 'citations' | 'confidence'> {
  const hasCitations = (draft.citations?.length ?? 0) > 0;
  const isRefusal = draft.content === NO_DATA_RESPONSE;

  if (isRefusal) return { content: NO_DATA_RESPONSE, citations: [], confidence: 'no_data' };
  if (hasCitations) return { content: draft.content, citations: draft.citations, confidence: 'grounded' };

  // Model produced prose without citations: downgrade to refusal (non-invention policy).
  return { content: NO_DATA_RESPONSE, citations: [], confidence: 'no_data' };
}

export function isGrounded(message: Pick<AiMessage, 'citations' | 'confidence'>): boolean {
  return message.confidence === 'grounded' && (message.citations?.length ?? 0) > 0;
}

/** Trim RAG context to a token budget (rough 4 chars/token heuristic). */
export function trimContext(chunks: string[], maxChars = 6000): string[] {
  const out: string[] = [];
  let used = 0;
  for (const c of chunks) {
    if (used + c.length > maxChars) break;
    out.push(c);
    used += c.length;
  }
  return out;
}

export type RagChunk = { text: string; citation: AiCitation };

export function buildContextBlock(chunks: RagChunk[]): string {
  return trimContext(chunks.map((c) => c.text)).join('\n---\n');
}
