import { t } from '../../shared/language.ts';
import type { EndingCollection } from '../discover/readerApi';

/** The picture a reader sends when they reach an ending. It names the ending they saw and never quotes it: friends have not read it yet. */
export type EndingCardInfo = {
  title: string;
  workTitle: string;
  collection: EndingCollection | null;
  address: string;
};
type Picture = CanvasImageSource & { width: number; height: number };
export const cardWidth = 1080,
  cardHeight = 1350;
// A white photo card on pink: the picture in its frame, then what was reached.
const edge = 56,
  frame = 84,
  margin = 108,
  inner = cardWidth - margin * 2,
  frameWidth = cardWidth - frame * 2;
const font = (weight: number, size: number) =>
  `${weight} ${size}px Pretendard, -apple-system, sans-serif`;

/** Breaks at spaces where it can, inside a word where it must, and ends with … when the lines run out. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxLines: number,
  width = inner,
): string[] {
  const fits = (line: string) => ctx.measureText(line).width <= width;
  let rest = [...text.replace(/\s+/g, ' ').trim()];
  const lines: string[] = [];
  while (rest.length) {
    let end = rest.length;
    while (end > 1 && !fits(rest.slice(0, end).join(''))) end--;
    if (end < rest.length && lines.length === maxLines - 1) {
      while (end > 1 && !fits(`${rest.slice(0, end).join('')}…`)) end--;
      lines.push(`${rest.slice(0, end).join('').trimEnd()}…`);
      break;
    }
    if (end < rest.length && rest[end] !== ' ') {
      const space = rest.lastIndexOf(' ', end - 1);
      if (space > 0) end = space;
    }
    lines.push(rest.slice(0, end).join(''));
    rest = rest.slice(rest[end] === ' ' ? end + 1 : end);
  }
  return lines;
}
export function drawEndingCard(
  ctx: CanvasRenderingContext2D,
  card: EndingCardInfo,
  { art, logo }: { art: Picture | null; logo: Picture | null },
) {
  const box = (x: number, y: number, width: number, height: number, radius: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
  };
  const blend = (x: number, y: number, from: string, to: string) => {
    const paint = ctx.createLinearGradient(0, 0, x, y);
    paint.addColorStop(0, from);
    paint.addColorStop(1, to);
    return paint;
  };
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = blend(0, cardHeight, '#ffc9dd', '#fff0f5');
  ctx.fillRect(0, 0, cardWidth, cardHeight);
  ctx.save();
  ctx.shadowColor = 'rgba(194,24,91,.22)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#fff';
  box(edge, edge, cardWidth - edge * 2, cardHeight - edge * 2, 48);
  ctx.fill();
  ctx.restore();

  ctx.font = font(700, 80);
  const title = wrap(ctx, card.title, 2),
    frameHeight = 860 - (title.length - 1) * 96;
  ctx.save();
  box(frame, frame, frameWidth, frameHeight, 30);
  ctx.clip();
  if (art) {
    const scale = Math.max(frameWidth / art.width, frameHeight / art.height),
      width = frameWidth / scale,
      height = frameHeight / scale;
    // Covers keep faces near the top and their lettering at the bottom, so a tall picture loses its lower part.
    ctx.drawImage(
      art,
      (art.width - width) / 2,
      (art.height - height) * 0.06,
      width,
      height,
      frame,
      frame,
      frameWidth,
      frameHeight,
    );
  } else {
    // No picture: the frame becomes a book cover with the work's own title.
    ctx.fillStyle = blend(frameWidth, frameHeight, '#ffa9c8', '#ff2d7a');
    ctx.fillRect(frame, frame, frameWidth, frameHeight);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    box(560, -60, 620, 620, 310);
    ctx.fill();
    ctx.font = font(700, 104);
    ctx.fillStyle = '#fff';
    const name = wrap(ctx, card.workTitle, 3);
    let y = frame + frameHeight / 2 - (name.length - 1) * 64;
    for (const line of name) {
      ctx.fillText(line, margin + 20, y);
      y += 128;
    }
  }
  ctx.restore();

  let y = frame + frameHeight + 72;
  ctx.font = font(700, 34);
  const count = card.collection?.total
    ? t('엔딩 {reached} / {total}', {
        reached: card.collection.reached,
        total: card.collection.total,
      })
    : t('엔딩');
  ctx.fillStyle = '#e0185f';
  ctx.textAlign = 'right';
  ctx.fillText(count, cardWidth - margin, y);
  ctx.textAlign = 'left';
  const room = inner - ctx.measureText(count).width - 40;
  ctx.font = font(600, 34);
  ctx.fillStyle = '#684652';
  ctx.fillText(wrap(ctx, card.workTitle, 1, room)[0] ?? '', margin, y);
  ctx.font = font(700, 80);
  ctx.fillStyle = '#18181b';
  y += 96;
  for (const line of title) {
    ctx.fillText(line, margin - 3, y);
    y += 96;
  }
  if (card.collection?.total) {
    const { total, reached } = card.collection,
      gap = total > 12 ? 6 : 12,
      width = (inner - gap * (total - 1)) / total;
    for (let index = 0; index < total; index++) {
      ctx.fillStyle = index < reached ? '#ff2d7a' : '#ffdce8';
      box(margin + index * (width + gap), 1152, width, 12, 6);
      ctx.fill();
    }
  }
  if (logo) ctx.drawImage(logo, margin - 6, 1188, 228, (228 * logo.height) / logo.width);
  ctx.font = font(600, 30);
  ctx.fillStyle = '#716a76';
  ctx.textAlign = 'right';
  ctx.fillText(card.address, cardWidth - margin, 1230);
}
/** A picture that is missing or that another site refuses to lend is left out; the card still works. */
function load(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}
export async function createEndingImage(
  card: EndingCardInfo,
  artUrl: string | null,
): Promise<File | null> {
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Only the font pieces these letters need are fetched.
  const letters = `${card.title}${card.workTitle}${card.address}${t('엔딩')} 0123456789/…`;
  const [art, logo] = (await Promise.all([
    load(artUrl),
    load('/brand/iruka-logo-pink.webp'),
    ...[600, 700].map((weight) => document.fonts.load(font(weight, 34), letters).catch(() => [])),
  ])) as [HTMLImageElement | null, HTMLImageElement | null];
  drawEndingCard(ctx, card, { art, logo });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob && new File([blob], 'iruka-ending.png', { type: 'image/png' });
}
export async function shareEnding(
  {
    title,
    workTitle,
    collection,
    url,
    image,
  }: Omit<EndingCardInfo, 'address'> & { url: string; image: File | null },
  device: Pick<Navigator, 'clipboard'> & Partial<Pick<Navigator, 'share' | 'canShare'>>,
): Promise<'shared' | 'copied' | 'closed'> {
  const text = t("「{workTitle}」에서 '{title}' 엔딩을 봤어요.{value}", {
    workTitle,
    title,
    value: collection ? ` (${collection.reached}/${collection.total})` : '',
  });
  try {
    if (!device.share) {
      await device.clipboard.writeText(`${text} ${url}`);
      return 'copied';
    }
    const files = image ? [image] : [];
    await device.share({
      title,
      text,
      url,
      ...(files.length && device.canShare?.({ files }) && { files }),
    });
    return 'shared';
  } catch {
    return 'closed'; /* the reader closed the share sheet */
  }
}
