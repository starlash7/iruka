import { t } from '../../shared/language';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { Button } from '../../ui';
import { voiceLines, voiceUrl } from './storyMedia';
import media from './storyMedia.json';
/** Reads a scene aloud line by line. Renders nothing unless the whole scene is recorded. Never starts by itself. */
export function ListenButton({ content }: { content: string }) {
  const lines = useMemo(() => voiceLines(content, media.voices), [content]);
  const player = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle');
  function stop(next: 'idle' | 'failed' = 'idle') {
    const audio = player.current;
    player.current = null;
    if (audio) {
      audio.onended = audio.onerror = null;
      audio.pause();
    }
    setState(next);
  }
  useEffect(
    () => () => {
      player.current?.pause();
      player.current = null;
    },
    [content],
  );
  if (!lines) return null;
  function start() {
    // One element for every line: phones only allow sound from the element the tap started.
    const audio = new Audio();
    player.current = audio;
    let index = 0;
    setState('playing');
    const play = () => {
      if (player.current !== audio) return;
      if (index >= lines!.length) {
        stop();
        return;
      }
      audio.src = voiceUrl(lines![index++].id);
      audio.play().catch(() => {
        if (player.current === audio) stop('failed');
      });
    };
    audio.onended = play;
    audio.onerror = () => {
      if (player.current === audio) stop('failed');
    };
    play();
  }
  const playing = state === 'playing';
  const label = playing ? t('멈추기') : t('AI 음성으로 듣기');
  return (
    <span className="listen">
      {state === 'failed' && <span role="alert">{t('재생하지 못했어요')}</span>}
      <Button
        variant={playing ? 'primary' : 'ghost'}
        icon={!playing}
        className="listen-button"
        aria-label={label}
        title={label}
        onClick={() => (playing ? stop() : start())}
      >
        {playing ? (
          <>
            <Square size={12} fill="currentColor" aria-hidden="true" />
            {t('AI 음성')}
          </>
        ) : (
          <Volume2 size={20} aria-hidden="true" />
        )}
      </Button>
    </span>
  );
}
