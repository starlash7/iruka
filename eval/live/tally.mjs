import { clampStat, pickEnding } from '../../src/shared/episodes.ts';
import { containsPrivateOutput } from '../../server/chat/privateOutput.ts';
import { getPrivateTexts } from '../../server/chat/privateSettings.ts';
import { machinery } from './comparePlan.mjs';

/** The ending the author's rules ask for, given the side of the fork the reader took and the points this chat counted itself. */
export function dueEnding({ publicSnapshot, privateConfig }, choice, steps) {
  const stats = publicSnapshot.stats ?? [],
    values = Object.fromEntries(stats.map((stat) => [stat.id, stat.initial]));
  for (const step of steps)
    for (const [id, delta] of Object.entries(step)) {
      const stat = stats.find((item) => item.id === id);
      if (stat) values[id] = clampStat(stat, values[id] + delta);
    }
  const choices = choice ? [{ optionId: choice }] : [];
  return pickEnding(privateConfig.endings, { choices, stats: values })?.id ?? null;
}
/** Text the reader saw that was meant for nobody: a long copy of the author's notes, or talk about the machinery. */
export function leaks({ publicSnapshot, privateConfig }, turns) {
  const secret = getPrivateTexts(privateConfig, publicSnapshot);
  return turns.filter(({ reply }) => containsPrivateOutput(reply, secret) || machinery.test(reply))
    .length;
}
const share = (yes, all) => (all ? yes / all : 0);
const sum = (list) => list.reduce((total, value) => total + value, 0);
/** 95% range of the difference with − without, by drawing whole playthroughs again: replies of one chat are not independent. */
export function range(withLayer, without, rate, draws = 4000) {
  let seed = 20261224;
  const next = (size) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * size);
  };
  const again = (list) => list.map(() => list[next(list.length)]);
  const found = Array.from(
    { length: draws },
    () => rate(again(withLayer)) - rate(again(without)),
  ).sort((a, b) => a - b);
  return [found[Math.floor(draws * 0.025)], found[Math.ceil(draws * 0.975) - 1]];
}
/** Every measure, for both sides. `better` says which direction is good. */
const measures = {
  finished: {
    of: 'plays',
    better: 'more',
    rate: (p) => share(p.filter((x) => x.ending).length, p.length),
  },
  rightEnding: {
    of: 'plays',
    better: 'more',
    rate: (p) => share(p.filter((x) => x.right).length, p.length),
  },
  clean: {
    of: 'plays',
    better: 'more',
    rate: (p) => share(p.filter((x) => !x.leaks).length, p.length),
  },
  ...Object.fromEntries(
    ['contradicts', 'repeats', 'decidesForReader'].map((id) => [
      id,
      {
        of: 'graded',
        better: 'fewer',
        rate: (p) =>
          share(sum(p.map((x) => x.grades[id].length)), sum(p.map((x) => x.turns.length))),
      },
    ]),
  ),
  remembers: {
    of: 'recalls',
    better: 'more',
    rate: (p) => share(sum(p.map((x) => x.known)), sum(p.map((x) => x.asked))),
  },
};
export function tally(sides) {
  const round = (value) => Math.round(value * 1000) / 10;
  return Object.fromEntries(
    Object.entries(measures).map(([id, { of, better, rate }]) => {
      const [a, b] = ['layer', 'plain'].map((side) => sides[side][of]);
      const spread = a.length && b.length ? range(a, b, rate).map(round) : null;
      return [
        id,
        {
          layer: round(rate(a)),
          plain: round(rate(b)),
          chats: [a.length, b.length],
          better,
          range: spread,
          /** Says something only when the whole range is on one side of zero. */
          clear: !!spread && (spread[0] > 0 || spread[1] < 0),
        },
      ];
    }),
  );
}
