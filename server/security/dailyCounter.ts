export const kstDay = (time = Date.now()) =>
  new Date(time + 9 * 3600000).toISOString().slice(0, 10);
/** Counts per key that start over every KST day. In memory on purpose: visitor addresses are never written down,
 * and a restart only makes a limit more generous. */
export function createDailyCounter() {
  let day = '';
  const used = new Map<string, number>();
  const today = () => {
    if (day !== kstDay()) {
      day = kstDay();
      used.clear();
    }
    return used;
  };
  return {
    get: (key: string) => today().get(key) ?? 0,
    add: (key: string, amount = 1) => void today().set(key, (today().get(key) ?? 0) + amount),
  };
}
