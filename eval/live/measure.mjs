/** List prices in US dollars per million tokens, platform.claude.com, December 2026, prompts up to 100K. */
export const prices = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-opus-5-6': { input: 4, output: 20 },
};
export function dollars(model, { input, output }) {
  const price = prices[model];
  if (!price) throw new Error(`${model}의 가격을 eval/live/measure.mjs에 먼저 적어 주세요.`);
  return (input * price.input + output * price.output) / 1e6;
}
function middle(list) {
  const sorted = [...list].sort((a, b) => a - b),
    half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}
const seconds = (list) => ({
  middle: Number((middle(list) / 1000).toFixed(1)),
  slowest: Number((Math.max(...list) / 1000).toFixed(1)),
});
/** What one paid run measured. The README quotes the saved result (eval/live/latest.json) and case 43 compares the two, so no number is typed by hand. */
export function measure({ date, writer, grader, turns, used, yes, questions }) {
  const { calls, input, output } = used[writer];
  return {
    date,
    writer,
    grader,
    replies: turns.length,
    yes,
    questions,
    firstWordsSeconds: seconds(turns.map((turn) => turn.firstMs)),
    wholeReplySeconds: seconds(turns.map((turn) => turn.doneMs)),
    writerCalls: calls,
    inputPerReply: Math.round(input / turns.length),
    outputPerReply: Math.round(output / turns.length),
    dollarsPer1000Replies: Number(
      ((dollars(writer, used[writer]) / turns.length) * 1000).toFixed(2),
    ),
  };
}
