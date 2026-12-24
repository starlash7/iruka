import { locale, t } from '../../shared/language.ts';
import { loreBudget, selectLorebook } from '../../shared/lorebook.ts';
import type { StudioDraft } from './types.ts';
export type PublishField = { section: string; field: string; label: string };
export type WritingTip = PublishField & { id: string };
/** Settings the model reads on every reply; past this the author should move some into the lorebook. A line to review at, not a limit. */
const reviewLength = 10000;
const strongWordLimit = 3;
/** Settings that publish fine but that the model would never read, or would follow wrongly. Labels never quote the author's text,
 * and every tip points at the field to fix. Only what code can tell for sure belongs here; the rest is advice beside the fields. */
export function findWritingTips({
  publicSnapshot: s,
  privateConfig: p,
}: StudioDraft): WritingTip[] {
  const tips: WritingTip[] = [],
    add = (id: string, section: string, field: string, label: string) => {
      tips.push({ id, section, field, label });
    };
  const rules = `${p.systemPrompt}\n${p.outputRules}`,
    guides = p.episodeGuides ?? [],
    alwaysOn = p.lorebook.filter((entry) => entry.alwaysOn);
  if (/오늘 처음|방금 (?:처음 )?만[났난]|지금 막/.test(p.systemPrompt))
    add(
      'timeBound',
      'basic',
      'systemPrompt',
      t('이야기 방향: 곧 틀려질 첫 만남 이야기는 숨김 시작 상황으로 옮기기'),
    );
  if ((rules.match(/반드시|절대|무조건/g) ?? []).length > strongWordLimit)
    add(
      'strongWords',
      'basic',
      'systemPrompt',
      t('이야기 방향: 반드시·절대 같은 말은 꼭 지킬 {strongWordLimit}곳에만 쓰기', {
        strongWordLimit,
      }),
    );
  const always = [
    rules,
    ...p.characterSettings.flatMap((item) => [item.description, item.speechStyle]),
    ...alwaysOn.map((entry) => entry.content),
  ].join('').length;
  if (always > reviewLength)
    add(
      'tooLong',
      'basic',
      'systemPrompt',
      t('늘 읽는 설정이 {always}자예요. 가끔 필요한 내용은 설정집 키워드로 옮기기', {
        always: always.toLocaleString(locale()),
      }),
    );
  s.characters.forEach((character, i) => {
    const setting = p.characterSettings.find((item) => item.characterId === character.id);
    if (
      character.name.trim() &&
      !setting?.description.trim() &&
      !setting?.speechStyle.trim() &&
      !p.systemPrompt.includes(character.name.trim())
    )
      add(
        'voice',
        'characters',
        `characters.${i}.speechStyle`,
        t('인물 {value}: 성격과 말투 적기', { value: i + 1 }),
      );
  });
  const firstWords = p.examples.map((example) =>
    example.assistant
      .replace(/^\s*@[^@\n]+@/, '')
      .trim()
      .split(/[.!?…\n]/)[0]
      .trim(),
  );
  firstWords.forEach((words, i) => {
    if (words && firstWords.indexOf(words) < i)
      add(
        'sameExample',
        'examples',
        `examples.${i}.assistant`,
        t('예시 {value}: 앞 예시와 다른 첫마디로 시작하기', { value: i + 1 }),
      );
  });
  s.episodes?.forEach((episode, i) => {
    if (!guides.find((guide) => guide.episodeId === episode.id)?.direction.trim())
      add(
        'direction',
        'episodes',
        `episodes.${i}.direction`,
        t('{value}화: 일어날 일과 끝나는 순간 적기', { value: i + 1 }),
      );
  });
  const story = [p.systemPrompt, ...guides.map((guide) => guide.direction)].join('\n');
  s.stats?.forEach((stat, i) => {
    if (stat.label.trim() && !story.includes(stat.label.trim()) && !story.includes(stat.id))
      add(
        'statNeverMoves',
        'episodes',
        `stats.${i}.label`,
        t('상태 값 {value}: 언제 오르고 내리는지 진행 방향에 적기', { value: i + 1 }),
      );
  });
  const read = new Set(selectLorebook(p.lorebook, [], loreBudget, true));
  p.lorebook.forEach((entry, i) => {
    const keywords = entry.keywords.map((word) => word.trim()).filter(Boolean),
      tip = (id: string, field: string, label: string) =>
        add(
          id,
          'lorebook',
          `lorebook.${i}.${field}`,
          t('설정 {value}: {label}', { value: i + 1, label }),
        );
    if (entry.alwaysOn) {
      if (!read.has(entry))
        tip(
          'loreDropped',
          'content',
          t('상시 설정이 너무 많아 AI가 읽지 못해요. 줄이거나 키워드로 바꾸기'),
        );
    } else if (!keywords.length)
      tip('noKeyword', 'keywords', t('키워드가 없어 AI가 읽지 못해요. 키워드 넣기'));
    else if (keywords.some((word) => word.length < 2))
      tip(
        'shortKeyword',
        'keywords',
        t('한 글자 키워드는 아무 때나 걸려요. 두 글자 이상으로 바꾸기'),
      );
  });
  return tips;
}
