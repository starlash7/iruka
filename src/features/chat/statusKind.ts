/** What a status label is about, so it can be shown as a picture. Authors write any label they like, in Korean or English;
 * the first match wins, so the narrower word stands above the wider one ("이 층의 규칙" is a rule, not a floor). */
const kinds = [
  ['rule', /규칙|\brules?\b/i],
  ['clue', /단서|증거|불가사의|글자|\b(?:clues?|evidence|mystery)\b/i],
  ['people', /의심|용의자|손님|상대|곁에|\b(?:suspicion|suspects?|guests?|company)\b/i],
  ['weather', /날씨|바람|기온|\b(?:weather|wind)\b/i],
  ['until', /까지$|남은 (?:시간|날)|\b(?:until|time left|days left)\b/i],
  ['clock', /시각|시간|\b(?:time|hour|clock)\b/i],
  ['date', /날짜|^날$| 날$| 후$|며칠|\b(?:dates?|days?)\b/i],
  ['moon', /^달의|\bmoon\b/i],
  ['place', /장소|위치|\b(?:place|location|where)\b/i],
  ['floor', /층|\bfloor\b/i],
  ['home', /가게|집 안|\b(?:shop|house|home)\b/i],
  ['map', /해도|지도|\b(?:map|chart)\b/i],
  ['drink', /음료|찻잔|커피|\b(?:tea|drink|coffee)\b/i],
  ['food', /요리|밥상|음식|\b(?:food|meal|dish)\b/i],
  ['flower', /꽃|\bflowers?\b/i],
  ['money', /매출|재산|\b(?:money|gold|sales)\b/i],
  ['ticket', /승차권|티켓|\btickets?\b/i],
  ['item', /물건|가진 것|분실물|소지품|\b(?:items?|carrying|inventory)\b/i],
  ['shield', /방어막|보호막|\bshields?\b/i],
  ['enemy', /적함|적군|\benem(?:y|ies)\b/i],
  ['mood', /분위기|기분|\bmood\b/i],
  ['fame', /평판|명성|\b(?:reputation|fame)\b/i],
  ['heart', /신뢰|호감|애정|동행|유대|체력|\b(?:trust|bond|affection|health|hp)\b/i],
] as const;
export type StatusKind = (typeof kinds)[number][0] | 'other';
export const statusKind = (label: string): StatusKind =>
  kinds.find(([, words]) => words.test(label))?.[0] ?? 'other';

export type StatusEntry = { label: string; value: string };
export function parseStatus(text: string): StatusEntry[] | null {
  const entries = text
    .split(/\n|\s+·\s+|\s*\|\s*/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = /^([^:：]{1,40})[:：]\s*(.{1,300})$/u.exec(line);
      return match ? { label: match[1].trim(), value: match[2].trim() } : null;
    });
  return entries.length && entries.every((entry) => entry !== null) ? entries : null;
}

/** One moment a value of the status window changed. */
export type StatusMoment = { messageId: string; value: string; change?: number };
type Told = { id: string; status?: string; story?: { stats?: Record<string, number> } | null };
/** Every reply on this path where the written value under `label` became another one. */
export function valueTrail(path: readonly Told[], label: string): StatusMoment[] {
  const trail: StatusMoment[] = [];
  for (const { id, status } of path) {
    const value = parseStatus(status ?? '')?.find((entry) => entry.label === label)?.value;
    if (value && value !== trail.at(-1)?.value) trail.push({ messageId: id, value });
  }
  return trail;
}
/** Every reply on this path that gave or took points, with what the reader had after it. */
export function pointTrail(
  path: readonly Told[],
  stat: { id: string; initial: number; min: number; max: number },
): StatusMoment[] {
  let value = stat.initial;
  return path.flatMap(({ id, story }) => {
    const before = value;
    value = Math.min(stat.max, Math.max(stat.min, value + (story?.stats?.[stat.id] ?? 0)));
    return value === before ? [] : [{ messageId: id, value: `${value}`, change: value - before }];
  });
}
