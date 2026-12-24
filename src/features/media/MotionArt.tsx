import { useState } from 'react';
import { motionFor } from './storyMedia';
import media from './storyMedia.json';
import './story-media.css';
const wantsStill = () =>
  typeof window === 'undefined' ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
  !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
/** Laid over a still image. The still stays visible until the video really plays, and for readers who save data or avoid motion. */
export function MotionArt({ image, className = '' }: { image: string; className?: string }) {
  const [still] = useState(wantsStill),
    [playing, setPlaying] = useState(false);
  const url = motionFor(image, media.motions);
  if (!url || still) return null;
  return (
    <video
      key={url}
      className={`motion-art ${playing ? 'is-playing' : ''} ${className}`}
      src={url}
      muted
      loop
      autoPlay
      playsInline
      disablePictureInPicture
      tabIndex={-1}
      aria-hidden="true"
      onPlaying={() => setPlaying(true)}
      onError={() => setPlaying(false)}
    />
  );
}
