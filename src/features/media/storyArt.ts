/** Whether an address may be shown as a picture: our own files or https. */
export const safeArt = (url?: string | null): url is string =>
  !!url && /^(https:\/\/|\/[^/])/.test(url);
/** The folder of one of our own stories, shared by its editions in other languages; null for anything else. */
export const storyName = (url?: string | null): string | null =>
  /^\/stories\/([\w-]+?)(?:-en)?\//.exec(url ?? '')?.[1] ?? null;
/** Image attributes for a picture shown `width` CSS pixels wide. Our own story art has smaller WebP copies
 * (scripts/media/story-art-sizes.py); anything else, such as an author's upload, is used as it is. */
export function storyArt(
  url: string,
  width?: number,
): { src: string; srcSet?: string; sizes?: string } {
  const match =
    /^(\/stories\/[\w-]+\/(?:cover|profile-[\w-]+|(banner|intro-[\w-]+|opening|synopsis)))\.(?:jpg|png|webp)$/.exec(
      url,
    );
  if (!match) return { src: url };
  const [, name, wide] = match,
    widths = wide ? [960, 1472] : [480, 832];
  // `src` comes last: some browsers start loading it before they see a srcSet set after it.
  return {
    sizes: width ? `${width}px` : '100vw',
    srcSet: widths.map((size) => `${name}-${size}.webp ${size}w`).join(', '),
    src: url,
  };
}
