import { t } from '../../shared/language.ts';
type Node = { id: string; parentMessageId: string | null };
export function getMessageBranch<T extends Node>(
  messages: readonly T[],
  activeId: string | null,
): T[] {
  const byId = new Map(messages.map((message) => [message.id, message]));
  const branch: T[] = [];
  const visited = new Set<string>();
  let id = activeId;
  while (id) {
    if (visited.has(id)) throw new Error(t('대화 분기가 올바르지 않아요.'));
    visited.add(id);
    const message = byId.get(id);
    if (!message) throw new Error(t('대화 메시지를 다시 불러와 주세요.'));
    branch.unshift(message);
    id = message.parentMessageId;
  }
  return branch;
}
/** Where a path was left: its newest message. Without this, picking an earlier path would cut it off at the message picked. */
export function latestLeaf<T extends Node>(messages: readonly T[], id: string): string {
  for (;;) {
    const next = messages.filter((item) => item.parentMessageId === id).at(-1);
    if (!next) return id;
    id = next.id;
  }
}
export function getSiblingMessages<T extends Node>(messages: readonly T[], message: T): T[] {
  return messages.filter((item) => item.parentMessageId === message.parentMessageId);
}
