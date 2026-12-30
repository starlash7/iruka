/**
 * One way to reach each ending, read from the work's own rules: [option, stat, points to earn, ending id].
 * An ending that asks for points gets exactly that many; the lesser one on the same road gets one fewer.
 */
export function routesTo(work) {
  const { endings } = work.privateConfig,
    options = work.publicSnapshot.episodes.flatMap((item) => item.choice?.options ?? []),
    claims = (ending, option) => ending.rule?.choices?.includes(option.id);
  return endings.map((ending) => {
    // An ending without a rule closes the road that only asks for points.
    const option = options.find((item) =>
        ending.rule
          ? claims(ending, item)
          : endings.filter((other) => claims(other, item)).every((other) => other.rule.stats),
      ),
      asked = endings.find((other) => claims(other, option) && other.rule.stats)?.rule.stats[0];
    return [
      option.id,
      asked?.id ?? '',
      asked ? asked.min - (ending.rule?.stats ? 0 : 1) : 0,
      ending.id,
    ];
  });
}
