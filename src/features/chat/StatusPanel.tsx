import { t } from '../../shared/language';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  Coins,
  Flower,
  Food,
  Heart,
  Hourglass,
  MapPin,
  Moon,
  Scroll,
  Search,
  Shield,
  Smiley,
  Sparkle,
  Stairs,
  Star,
  Storefront,
  Sword,
  Ticket,
  TreasureMap,
  Users,
  Weather,
} from '../../ui/icons';
import type { StoryStat, StoryStep } from '../../shared/episodes';
import { StoryImage } from '../media/StoryImage';
import { parseStatus, statusKind, type StatusKind, type StatusMoment } from './statusKind';

const pictures: Record<StatusKind, typeof Star> = {
  rule: Scroll,
  clue: Search,
  people: Users,
  weather: Weather,
  until: Hourglass,
  clock: Clock,
  date: Calendar,
  moon: Moon,
  place: MapPin,
  floor: Stairs,
  home: Storefront,
  map: TreasureMap,
  drink: Coffee,
  food: Food,
  flower: Flower,
  money: Coins,
  ticket: Ticket,
  item: Backpack,
  shield: Shield,
  enemy: Sword,
  mood: Smiley,
  fame: Star,
  heart: Heart,
  other: Sparkle,
};
const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);
type Gauge = StoryStat & { value: number };
/** What a press on one value of the window needs: when it changed, what to call that scene, and the way there. */
export type StatusHistory = {
  ofValue: (label: string) => StatusMoment[];
  ofPoint: (id: string) => StatusMoment[];
  scene: (messageId: string) => { name: string; said: string };
  goTo: (messageId: string) => void;
};
/** Where the story stands after a reply. The newest one lies open; the ones before it fold into a line. */
export function StatusPanel({
  text = '',
  open = false,
  story,
  gauges = [],
  characters = [],
  history,
}: {
  text?: string;
  open?: boolean;
  story?: StoryStep | null;
  /** The story's points as they stand after this reply. */
  gauges?: Gauge[];
  characters?: Array<{ name: string; imageUrl: string | null }>;
  /** Only the newest window has one: its values can be pressed. */
  history?: StatusHistory;
}) {
  const [asked, setAsked] = useState<string | null>(null);
  const change = (id: string) => story?.stats?.[id] ?? 0,
    moved = gauges.filter((gauge) => change(gauge.id));
  if (!text.trim() && !moved.length) return null;
  // A point the author also writes into the status text is drawn once, as a gauge.
  const entries = parseStatus(text)?.filter(
    (entry) => !gauges.some((gauge) => gauge.label === entry.label),
  );
  const cards = [
    ...(entries ?? []).map(({ label, value }) => {
      const kind = statusKind(label),
        faces =
          kind === 'people'
            ? characters.filter((item) => item.imageUrl && value.includes(item.name)).slice(0, 3)
            : [];
      return { key: label, label, value, kind, faces, gauge: null };
    }),
    ...gauges.map((gauge) => ({
      key: `point:${gauge.id}`,
      label: gauge.label,
      value: '',
      kind: statusKind(gauge.label),
      faces: [],
      gauge,
    })),
  ];
  const board = (
    <div className="chat-status-board">
      {!entries && text.trim() && <p>{text}</p>}
      {!!cards.length && (
        <ul>
          {cards.map(({ key, label, value, kind, faces, gauge }) => {
            const Picture = pictures[kind],
              body = (
                <>
                  <span className="chat-status-picture" aria-hidden="true">
                    {faces.length ? (
                      faces.map((face) => (
                        <StoryImage
                          key={face.name}
                          className="chat-character-portrait"
                          url={face.imageUrl!}
                          alt=""
                          zoomable={false}
                        />
                      ))
                    ) : (
                      <Picture size={20} weight="fill" />
                    )}
                  </span>
                  <span className="chat-status-words">
                    <small>{label}</small>
                    {gauge ? (
                      <Points gauge={gauge} change={change(gauge.id)} Picture={Picture} />
                    ) : (
                      <strong>{value}</strong>
                    )}
                  </span>
                </>
              );
            return (
              <Fragment key={key}>
                <li className={value.length > 24 ? 'is-long' : undefined}>
                  {history ? (
                    <button
                      type="button"
                      className="chat-status-item"
                      aria-expanded={asked === key}
                      title={t('{label} 변화 보기', { label })}
                      onClick={() => setAsked(asked === key ? null : key)}
                    >
                      {body}
                      <ChevronDown className="chat-status-chevron" size={14} />
                    </button>
                  ) : (
                    <div className="chat-status-item">{body}</div>
                  )}
                </li>
                {history && asked === key && (
                  <li className="chat-status-opened">
                    <Trail
                      label={label}
                      moments={gauge ? history.ofPoint(gauge.id) : history.ofValue(label)}
                      history={history}
                    />
                  </li>
                )}
              </Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
  if (open)
    return (
      <section className="chat-status is-open" aria-label={t('상태창')}>
        {board}
      </section>
    );
  return (
    <details className="chat-status">
      <summary aria-label={t('상태창')}>
        <span>
          {[
            ...(entries ? entries.map((entry) => entry.value) : [text]),
            ...moved.map((gauge) => `${gauge.label} ${signed(change(gauge.id))}`),
          ].join(' · ')}
        </span>
        <ChevronDown className="chat-status-chevron" size={14} aria-hidden="true" />
      </summary>
      {board}
    </details>
  );
}
/** A small number of points is counted in pictures; a large one is a bar. */
function Points({
  gauge: { value, min, max },
  change,
  Picture,
}: {
  gauge: Gauge;
  change: number;
  Picture: typeof Star;
}) {
  const span = Math.max(1, max - min);
  return (
    <span className="chat-points">
      {span <= 10 ? (
        <span className="chat-pips" aria-hidden="true">
          {Array.from({ length: span }, (_, index) => {
            const filled = index < value - min;
            return (
              <Picture
                key={index}
                size={16}
                weight="fill"
                className={
                  !filled ? undefined : index >= value - min - change ? 'is-new' : 'is-filled'
                }
              />
            );
          })}
        </span>
      ) : (
        <i aria-hidden="true">
          <em style={{ width: `${((value - min) / span) * 100}%` }} />
        </i>
      )}
      <strong>
        {value}
        <small>/{max}</small>
      </strong>
      {!!change && <b>{signed(change)}</b>}
    </span>
  );
}
/** When one value changed, and the way to each of those scenes. */
function Trail({
  label,
  moments,
  history,
}: {
  label: string;
  moments: StatusMoment[];
  history: StatusHistory;
}) {
  const box = useRef<HTMLDivElement>(null);
  // It opens below what was pressed, which can be under the edge of the chat.
  // The braces matter: Chrome answers a scroll with a promise, and React would call it as this effect's cleanup.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [label]);
  return (
    <div
      className="chat-status-trail"
      ref={box}
      role="group"
      aria-label={t('{label} 변화 보기', { label })}
    >
      {!moments.length && <p>{t('아직 바뀐 적이 없어요.')}</p>}
      {moments.map(({ messageId, value, change }) => {
        const { name, said } = history.scene(messageId);
        return (
          <button type="button" key={messageId} onClick={() => history.goTo(messageId)}>
            <small>{name}</small>
            {change ? <b>{signed(change)}</b> : <strong>{value}</strong>}
            <span>{said}</span>
            <ChevronRight size={14} />
          </button>
        );
      })}
    </div>
  );
}
