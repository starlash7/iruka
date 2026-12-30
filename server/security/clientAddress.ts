/** One IPv6 customer usually holds a whole /64, so its addresses count as one. */
export function addressKey(value: string | null | undefined): string {
  const ip = value?.trim() || 'unknown';
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::'),
    left = head ? head.split(':') : [],
    right = tail ? tail.split(':') : [];
  return [
    ...left,
    ...(tail === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill('0')),
    ...right,
  ]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}
