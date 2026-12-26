import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export const resource = (data) => ({ data, loading: false, error: null, reload() {} });
/** The chat screen as HTML, drawn by the real components from a chat the API returned. `state` can be changed between two drawings. */
export async function openChatRoom(view, { voices = [] } = {}) {
  const state = (globalThis.__chatRoom = {
    session: {
      view,
      preview: { text: '', images: [], status: '', ending: null },
      busy: false,
      locked: false,
      loading: false,
      notice: '',
      reload() {},
      mutate() {},
      send() {},
    },
    models: resource([{ id: 'm', name: '모델 이름', credits: 3, available: true }]),
    balance: resource({ available: 30 }),
  });
  const server = await createServer({
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
    server: { hmr: false, middlewareMode: true },
    plugins: [
      {
        name: 'chat-room',
        enforce: 'pre',
        transform(_code, id) {
          if (id.endsWith('/chat/useChatSession.ts'))
            return 'export const useChatSession=()=>globalThis.__chatRoom.session;';
          if (id.endsWith('/discover/useResource.ts'))
            return 'export const useResource=load=>load();';
          if (id.endsWith('/discover/ReaderProvider.tsx'))
            return 'export const useReader=()=>({api:{getModels:()=>globalThis.__chatRoom.models,getBalance:()=>globalThis.__chatRoom.balance},href:path=>path,navigate(){}});';
          if (id.endsWith('/discover/ReaderLayout.tsx'))
            return 'export const ReaderLayout=({children})=>children;';
          if (id.endsWith('/media/storyMedia.json')) return JSON.stringify({ voices, motions: [] });
        },
      },
    ],
  });
  const { ChatRoom } = await server.ssrLoadModule('/src/features/chat/ChatPage.tsx');
  return {
    state,
    draw: () => renderToStaticMarkup(createElement(ChatRoom, { params: { chatId: 'c' } })),
    async close() {
      delete globalThis.__chatRoom;
      await server.close();
    },
  };
}
