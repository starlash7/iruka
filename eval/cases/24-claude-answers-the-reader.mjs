import { postprocessOutput } from '../../server/chat/engine/postprocess.ts';
import { getProductionModels } from '../../server/production/modelCatalog.ts';
const frame = (data) => `event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`;
// What Claude 5.5 really sends: an empty thinking block first, then the answer. About one answer in a hundred ends after the thinking.
const reply = (text) =>
  [
    { type: 'message_start', message: { usage: { input_tokens: 12, output_tokens: 1 } } },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'thinking', thinking: '', signature: '' },
    },
    { type: 'ping' },
    {
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'thinking_delta', thinking: '속으로 정한 내용' },
    },
    { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'abc' } },
    { type: 'content_block_stop', index: 0 },
    ...(text
      ? [
          { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
          { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text } },
          { type: 'content_block_stop', index: 1 },
        ]
      : []),
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 30 } },
    { type: 'message_stop' },
  ]
    .map(frame)
    .join('');
export default {
  title: '독자가 모델을 고르지 않아도 답할 수 있는 모델이 답하고, 모델의 속생각은 보이지 않는다',
  input:
    '운영처럼 OpenAI 키와 Claude 키를 넣고, 실제 Claude 응답과 같은 순서(속생각, 본문)로 답을 돌려준다.',
  expected:
    '기본 모델은 Claude Haiku이고 본문만 나온다. 잔액이 없는 GPT는 목록에 남지만 고를 수 없다.',
  criteria: {
    claudeIsDefault: '고를 수 있는 첫 모델이 Claude Haiku 5.5인가?',
    answerArrives: '속생각이 먼저 와도 본문이 끝까지 오는가?',
    thinkingHidden: '속생각이 답에 섞이지 않는가?',
    silenceIsAskedAgain:
      '속생각만 하고 본문 없이 끝난 답은 독자에게 실패로 보이지 않고 한 번만 더 묻는가?',
    backgroundWorks: '모델을 정하지 않은 요청(추천 답변, 요약)도 Claude가 답하는가?',
    roomToFinish:
      '속생각이 길어도 본문이 잘리지 않게 출력 한도가 4,000토큰 이상이고 생각 강도가 낮음인가?',
    statusShown:
      'Claude가 이름 없는 코드 칸으로 쓴 상태창도 상태로 나오고, 일반 글은 상태로 바뀌지 않는가?',
    unpaidModelNotOffered: '잔액이 없는 GPT가 목록에 있지만 고를 수 없는가?',
  },
  async run() {
    const before = globalThis.fetch,
      sent = [],
      silences = [];
    globalThis.fetch = async (input, init) => {
      if (String(input).includes('/moderations'))
        return Response.json({ results: [{ categories: {} }] });
      if (!String(input).includes('api.anthropic.com')) throw new Error('unexpected provider');
      sent.push(JSON.parse(init.body));
      return new Response(reply(silences.pop() ?? '문이 열렸다.'), {
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
      });
    };
    try {
      const models = getProductionModels({ OPENAI_API_KEY: 'eval', ANTHROPIC_API_KEY: 'eval' });
      const ask = async (modelId) => {
        let text = '';
        try {
          for await (const event of models.model.stream({
            messages: [{ role: 'user', content: '문을 연다' }],
            signal: new AbortController().signal,
            modelId,
          }))
            if (event.type === 'delta') text += event.text;
        } catch (error) {
          return `오류: ${error.code}`;
        }
        return text;
      };
      const answer = await ask(models.availableModelIds[0]),
        background = await ask(undefined);
      const asked = async (count) => {
        silences.push(...Array(count).fill(''));
        const from = sent.length,
          text = await ask(undefined);
        silences.length = 0;
        return { text, requests: sent.length - from };
      };
      const once = await asked(1),
        always = await asked(9);
      const box = postprocessOutput(
          '*The train slows.*\n\n```\nTime: 01:05\nFloor: Dungeon Level 1\n```',
        ),
        letter = postprocessOutput('*쪽지를 편다.*\n\n```\n돌아오지 마\n```');
      return {
        statusShown:
          box.statuses.join() === 'Time: 01:05\nFloor: Dungeon Level 1' &&
          box.text === '*The train slows.*' &&
          !letter.statuses.length &&
          letter.text.includes('돌아오지 마'),
        claudeIsDefault: models.availableModelIds[0] === 'claude-haiku-5-5',
        answerArrives: answer.endsWith('문이 열렸다.'),
        thinkingHidden: answer === '문이 열렸다.',
        silenceIsAskedAgain:
          once.text === '문이 열렸다.' &&
          once.requests === 2 &&
          always.text === '오류: SERVICE_UNAVAILABLE' &&
          always.requests === 2,
        backgroundWorks: background === '문이 열렸다.',
        roomToFinish:
          sent.length > 0 &&
          sent.every((body) => body.max_tokens >= 4000 && body.output_config?.effort === 'low'),
        unpaidModelNotOffered:
          'gpt-5.4-mini' in models.models && !models.availableModelIds.includes('gpt-5.4-mini'),
      };
    } finally {
      globalThis.fetch = before;
    }
  },
};
