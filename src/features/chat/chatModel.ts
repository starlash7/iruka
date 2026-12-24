import type { ModelOption } from '../discover/readerApi';
const chatModelKey = (chatId: string) => `iruka:reader:chat-model-v1:${chatId}`;
/** The preferred model when it is available, otherwise the first available model. */
export function pickModel(models: readonly ModelOption[] | undefined | null, preferred: string) {
  return (
    models?.find((item) => item.available && item.id === preferred) ??
    models?.find((item) => item.available)
  );
}
export function readChatModel(storage: Pick<Storage, 'getItem'>, chatId: string) {
  try {
    const value = storage.getItem(chatModelKey(chatId));
    return value && value.length <= 50 ? value : '';
  } catch {
    return '';
  }
}
export function saveChatModel(storage: Pick<Storage, 'setItem'>, chatId: string, modelId: string) {
  try {
    storage.setItem(chatModelKey(chatId), modelId);
    return true;
  } catch {
    return false;
  }
}
