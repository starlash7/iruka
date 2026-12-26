import { t } from '../../shared/language';
import { Button } from '../../ui';
import type { StudioDraft, StudioWork } from './types';
import { findWritingTips, type PublishField } from './writingTips';
export type { PublishField };

export function focusPublishField(root: HTMLElement, target: PublishField) {
  const control = root.querySelector<HTMLElement>(`[data-editor-field="${target.field}"]`);
  if (!control) return;
  const details = control.closest('details');
  if (details) details.open = true;
  control.focus();
  control.scrollIntoView({ block: 'nearest' });
}

// Required-field guidance mirrors server/studio/validate.ts; publishing still validates on the server.
export function missingPublishFields(d: StudioDraft) {
  const missing: PublishField[] = [];
  const require = (value: string, section: string, field: string, label: string) => {
    if (!value.trim()) missing.push({ section, field, label });
  };
  require(d.title, 'basic', 'title', t('작품 이름'));
  require(d.privateConfig.systemPrompt, 'basic', 'systemPrompt', t('이야기 방향'));
  d.publicSnapshot.characters.forEach((c, i) =>
    require(c.name, 'characters', `characters.${i}.name`, t('인물 {value} 이름', { value: i + 1 })),
  );
  if (!d.publicSnapshot.openings.length)
    missing.push({ section: 'openings', field: 'openings.add', label: t('시작 상황 1개 이상') });
  d.publicSnapshot.openings.forEach((o, i) => {
    require(o.title, 'openings', `openings.${i}.title`, t('시작 {value} 이름', { value: i + 1 }));
    require(o.prologue, 'openings', `openings.${i}.prologue`, t('시작 {value} 프롤로그', {
      value: i + 1,
    }));
  });
  if (d.mode === 'character' && !d.privateConfig.examples.length)
    missing.push({
      section: 'examples',
      field: 'examples.add',
      label: t('예시 대화 1개 이상 (사용자·답변)'),
    });
  d.privateConfig.examples.forEach((e, i) => {
    require(e.user, 'examples', `examples.${i}.user`, t('예시 {value} 사용자', { value: i + 1 }));
    require(e.assistant, 'examples', `examples.${i}.assistant`, t('예시 {value} 답변', {
      value: i + 1,
    }));
  });
  d.privateConfig.lorebook.forEach((l, i) => {
    require(l.category, 'lorebook', `lorebook.${i}.category`, t('설정 {value} 카테고리', {
      value: i + 1,
    }));
    require(l.content, 'lorebook', `lorebook.${i}.content`, t('설정 {value} 내용', {
      value: i + 1,
    }));
  });
  d.privateConfig.endings.forEach((e, i) => {
    require(e.title, 'endings', `endings.${i}.title`, t('엔딩 {value} 이름', { value: i + 1 }));
    require(e.condition, 'endings', `endings.${i}.condition`, t('엔딩 {value} 조건', {
      value: i + 1,
    }));
    require(e.text, 'endings', `endings.${i}.text`, t('엔딩 {value} 내용', { value: i + 1 }));
  });
  return missing;
}

export function PublishReadiness({
  draft,
  onSelect,
  disabled,
}: {
  draft: StudioDraft;
  onSelect: (target: PublishField) => void;
  disabled: boolean;
}) {
  const missing = missingPublishFields(draft),
    tips = findWritingTips(draft);
  const list = (items: PublishField[]) => (
    <ul>
      {items.map((item) => (
        <li key={`${item.field} ${item.label}`}>
          <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onSelect(item)}>
            {item.label}
          </Button>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="studio-readiness" aria-label={t('발행 준비')}>
      <h2>{t('발행 준비')}</h2>
      {missing.length ? (
        <>
          <p>{t('필수 입력 {length}개가 남았어요.', { length: missing.length })}</p>
          {list(missing)}
        </>
      ) : (
        <p>{t('필수 입력을 채웠어요. 발행 시 입력 형식과 이미지 코드를 최종 확인해요.')}</p>
      )}
      {tips.length > 0 && (
        <>
          <p>
            {t(
              'AI가 놓치거나 다르게 읽을 수 있는 설정이 {length}개 있어요. 그대로 발행해도 돼요.',
              { length: tips.length },
            )}
          </p>
          {list(tips)}
        </>
      )}
    </section>
  );
}

export function PublicationStatus({ work }: { work: StudioWork }) {
  const published = work.versions.find((v) => v.id === work.work.publishedVersionId);
  return (
    <section className="studio-publication" aria-label={t('초안과 공개 버전')}>
      <h2>{t('현재 초안')}</h2>
      {work.work.publishedVersionId ? (
        <>
          <p>
            {published
              ? t('공개 중인 버전 {version}', { version: published.version })
              : t('발행된 버전 공개 중')}{' '}
            {t('· 초안 수정은 다시 발행해야 공개 버전에 반영돼요.')}
          </p>
          <a href={`/works/${encodeURIComponent(work.work.id)}`}>{t('공개 작품 보기')}</a>
        </>
      ) : (
        <p>{t('아직 발행하지 않은 초안이에요.')}</p>
      )}
    </section>
  );
}
