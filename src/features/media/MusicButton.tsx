import { t } from '../../shared/language';
import { useEffect, useRef, useState } from 'react';
import { Music } from '../../ui/icons';
import { Button } from '../../ui';
import type { StoryMusic } from './storyMusic';
/** Plays the story's song on repeat. Never starts by itself, and rests while the reader is on another tab. */
export function MusicButton({ music }: { music: StoryMusic }) {
  const player = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<'off' | 'on' | 'failed'>('off');
  function play() {
    const audio = (player.current ??= new Audio(music.url));
    audio.loop = true;
    audio.play().then(
      () => setState('on'),
      // Pausing before the song has loaded also lands here, and is not a failure.
      (error) => setState(error?.name === 'AbortError' ? 'off' : 'failed'),
    );
    setState('on');
  }
  useEffect(
    () => () => {
      player.current?.pause();
      player.current = null;
    },
    [music.url],
  );
  const on = state === 'on';
  useEffect(() => {
    if (!on) return;
    const rest = () => {
      if (document.hidden) player.current?.pause();
      else player.current?.play().catch(() => setState('off'));
    };
    document.addEventListener('visibilitychange', rest);
    return () => document.removeEventListener('visibilitychange', rest);
  }, [on]);
  const label = on ? t('배경 음악 끄기') : t('배경 음악 켜기');
  return (
    <span className="listen">
      {state === 'failed' && <span role="alert">{t('재생하지 못했어요')}</span>}
      <Button
        variant="ghost"
        icon
        className="music-button"
        aria-pressed={on}
        aria-label={label}
        title={label}
        onClick={() => {
          if (on) {
            player.current?.pause();
            setState('off');
          } else play();
        }}
      >
        <Music size={20} weight={on ? 'fill' : 'bold'} aria-hidden="true" />
      </Button>
    </span>
  );
}
