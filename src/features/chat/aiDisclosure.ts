/** AI 기본법: model replies carry a machine-readable mark next to the visible chat notice.
 * The author-written opening (the root assistant message) is not AI output. */
export const isAiGenerated = (message: { role: string; parentMessageId: string | null }) =>
  message.role === 'assistant' && message.parentMessageId !== null;
