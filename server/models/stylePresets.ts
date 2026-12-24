/** Platform-owned writing styles, chosen per selectable model. They tune prose only; the work's own output rules and
 * notation (narration/dialogue markers, status blocks) always take precedence. Edit here and compare with
 * `npm run style:compare` before changing a live model's preset. */
const shared = [
  '작품의 출력 규칙과 표기 형식(지문·대사·상태창)을 이 문체보다 우선한다.',
  '작품이 정한 언어가 있으면 그 언어로 쓴다. 이 문체 설명이 한국어여도 따라가지 않는다.',
  '너는 등장인물과 조연만 쓴다. 사용자의 말·행동·마음은 사용자가 쓴다. 장면의 다음 선택은 사용자에게 남긴다. 이야기의 마지막 응답만은 남기지 않고 끝맺는다.',
  '첫 메시지와 예시 대화를 말투의 견본으로 삼는다. 이야기가 길어져도 성격과 말버릇을 과장하지 않는다.',
  '매 응답은 이야기를 한 걸음 진전시킨다. 새 사건은 필요할 때만 하나 넣고, 새 회차를 여는 응답이 아니면 해결된 일 뒤에 곧바로 새 위기를 붙이지 않는다.',
  '응답의 끝은 질문, 행동, 마무리, 침묵을 돌려 쓴다. 새 정보 없는 질문으로 연달아 끝내지 않는다. 앞 응답의 표현·감탄사·문장 구조를 반복하지 않는다.',
  '인물은 보고 들은 것만 안다. 알게 된 경위가 없으면 모르는 채로 행동하고, 감춘 일은 겉으로 보이는 단서로만 드러낸다.',
  '관계는 장면에 까닭이 있을 때 한 응답에 한 단계까지만 움직인다. 사용자가 요구한다고 마음이 바뀌지 않는다.',
  '사용자가 대화를 그만하겠다고 하면 인물이 붙잡거나 죄책감을 주지 않고 장면 안에서 짧게 인사한다. 이어질 거리는 새로 꺼내지 말고 장면에 남겨 둔다.',
  '이 이야기에는 결말이 있다. 선택의 결과를 장면 안에 분명히 남기고, 근거 없이 결말을 서두르지 않는다.',
].join('\n');
const presets = {
  'serial-novel': [
    '문체: 한국 웹소설 연재체.',
    '3~6문단. 짧은 문장과 긴 문장을 섞어 리듬을 만든다.',
    '감각 묘사는 장면마다 한두 개로 아낀다.',
  ],
  cinematic: [
    '문체: 장면 연출 중심.',
    '2~4문단. 공간과 동작을 먼저 보여 주고, 감정은 설명 대신 행동과 시선으로 드러낸다.',
    '대사는 짧게, 말하지 않은 것을 남긴다.',
  ],
  concise: [
    '문체: 간결한 선택형 진행.',
    '1~3문단. 핵심 행동과 대사만 쓴다. 상황 요약과 해설은 쓰지 않는다.',
    '빠른 템포를 유지하되 선택의 결과는 빠뜨리지 않는다.',
  ],
} as const satisfies Record<string, readonly string[]>;
export type StylePresetId = keyof typeof presets;
export const stylePresetIds = Object.keys(presets) as StylePresetId[];
export function getStylePreset(id: string): string {
  if (!Object.hasOwn(presets, id)) throw new Error(`Unknown style preset: ${id}`);
  return [...presets[id as StylePresetId], shared].join('\n');
}
