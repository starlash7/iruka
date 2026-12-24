import { genreArtUrl } from './genreArt';
/** Round character portrait for a genre; tags without a picture show text only. */
export function GenreFace({ tag, size = 28 }: { tag: string; size?: number }) {
  const src = genreArtUrl(tag);
  return src ? <img className="genre-face" src={src} alt="" width={size} height={size} /> : null;
}
