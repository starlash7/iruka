import { locale, t } from '../../shared/language';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Page, Button, Tabs } from '../../ui';
import type { RoutePageProps } from '../../routes/paths';
import { createStudioClient } from './client';
import { useEditor } from './useEditor';
import { EditorFields } from './EditorFields';
import { AssetFields } from './AssetFields';
import { GalleryFields } from './GalleryFields';
import { Preview } from './Preview';
import { ImageField } from './ImageField';
import { StudioSession } from './StudioSession';
import {
  PublicationStatus,
  PublishReadiness,
  missingPublishFields,
  focusPublishField,
  type PublishField,
} from './PublishReadiness';
import { findWritingTips } from './writingTips';
import { StudioInsights } from './StudioInsights';
import './studio.css';
const steps = [
  ['basic', t('1. 기본 소개')],
  ['characters', t('2. 등장인물')],
  ['openings', t('3. 시작 상황')],
  ['episodes', t('4. 회차')],
  ['assets', t('이미지')],
  ['advanced', t('고급 설정')],
  ['preview', t('미리보기')],
];
const advanced = [
  ['prompt', t('프롬프트')],
  ['examples', t('예시 대화')],
  ['lorebook', t('설정집')],
  ['status', t('상태창·출력')],
  ['endings', t('엔딩')],
];
export default function EditorPage({ params, authEnabled = false }: RoutePageProps) {
  return (
    <StudioSession enabled={authEnabled}>
      {(identity) => (
        <Editor key={`${identity}:${params.workId}`} params={params} authEnabled={authEnabled} />
      )}
    </StudioSession>
  );
}
function Editor({ params, authEnabled = false }: RoutePageProps) {
  const client = useMemo(() => createStudioClient(authEnabled), [authEnabled]);
  const editor = useEditor(client, params.workId);
  const [tab, setTab] = useState('basic');
  const sections = useRef<HTMLFieldSetElement>(null);
  const [target, setTarget] = useState<PublishField | null>(null);
  useEffect(() => {
    if (target && sections.current) focusPublishField(sections.current, target);
  }, [target]);
  function changeStep(next: string) {
    setTab(next);
    requestAnimationFrame(() => {
      const control = sections.current?.querySelector<HTMLButtonElement>(
        '[role=tab][aria-selected=true]',
      );
      control?.focus({ preventScroll: true });
      sections.current?.scrollIntoView({ block: 'start' });
    });
  }
  const selectSection = (target: PublishField) => {
    setTab(advanced.some(([id]) => id === target.section) ? 'advanced' : target.section);
    setTarget({ ...target });
  };
  const missing = editor.draft ? missingPublishFields(editor.draft).length : 0,
    tips = editor.draft ? findWritingTips(editor.draft).length : 0;
  const fields = (id: string) => (
    <EditorFields
      tab={id}
      draft={editor.draft!}
      change={editor.change}
      renderImage={(target, label, value) => (
        <ImageField
          label={label}
          value={value}
          client={client}
          onUpload={(file) => editor.uploadImage(file, target)}
          onRemove={() =>
            editor.change((d) => {
              if (target.kind === 'cover') d.coverUrl = null;
              else if (target.kind === 'character') {
                const c = d.publicSnapshot.characters.find((c) => c.id === target.id);
                if (c) c.imageUrl = null;
              } else if (target.kind === 'opening') {
                const o = d.publicSnapshot.openings.find((item) => item.id === target.id);
                if (o) o.imageUrl = null;
              }
            })
          }
        />
      )}
    />
  );
  return (
    <Page
      className="studio-editor-page"
      title={t('작품 만들기')}
      description={t('소개와 인물, 첫 장면부터 이야기를 완성해 보세요.')}
    >
      <div className="studio-toolbar studio-save-bar">
        <a href="/studio">{t('← 내 작품')}</a>
        <span role="status">{editor.status}</span>
        <Button
          variant="secondary"
          size="sm"
          disabled={!editor.draft || editor.busy || !!editor.recovery}
          onClick={() => void editor.save().catch(() => {})}
        >
          {t('초안 저장')}
        </Button>
        <Button
          size="sm"
          disabled={!editor.draft || editor.busy || !!editor.recovery}
          onClick={() => void editor.publish()}
        >
          {t('발행')}
        </Button>
      </div>
      {editor.error && (
        <div role="alert">
          <p>{editor.error}</p>
          <Button variant="secondary" onClick={() => void editor.reload()}>
            {t('서버 저장본 확인')}
          </Button>
        </div>
      )}
      {editor.recovery && (
        <section className="studio-recovery">
          <h2>{t('저장하지 못한 복구본이 있어요')}</h2>
          <p>
            {t(
              '서버 저장본과 다릅니다. 다른 저장과 충돌하면 초안을 다운로드해 내용을 비교해 주세요.',
            )}
          </p>
          <Button onClick={editor.restoreRecovery}>{t('복구본으로 계속')}</Button>
          <Button variant="secondary" onClick={editor.discardRecovery}>
            {t('서버 저장본 사용')}
          </Button>
        </section>
      )}
      {editor.draft && editor.work && (
        <>
          <details className="studio-publication-details" open={missing > 0 || undefined}>
            <summary>
              {t('발행 준비')}{' '}
              <span>
                {missing ? t('{missing}개 입력 필요', { missing }) : t('필수 입력 완료')}
                {tips > 0 && t(' · 살펴볼 설정 {tips}개', { tips })}
              </span>
            </summary>
            <div className="studio-publish-summary">
              <PublicationStatus work={editor.work} />
              <PublishReadiness
                draft={editor.draft}
                disabled={editor.busy || !!editor.recovery}
                onSelect={selectSection}
              />
            </div>
          </details>
          <fieldset
            ref={sections}
            className="studio-editor"
            disabled={editor.busy || !!editor.recovery}
          >
            <Tabs
              label={t('작품 작성 순서')}
              value={tab}
              onChange={setTab}
              items={steps.map(([id, label]) => ({
                id,
                label,
                content:
                  id === 'preview' ? (
                    <Preview draft={editor.draft!} assets={editor.work!.assets} client={client} />
                  ) : id === 'assets' ? (
                    <div data-editor-section="assets" tabIndex={-1}>
                      <AssetFields
                        assets={editor.work!.assets}
                        draft={editor.draft!}
                        add={editor.addAsset}
                        change={editor.change}
                        client={client}
                        upload={(file, id) => editor.uploadImage(file, { kind: 'asset', id })}
                        uploadNew={(file) => editor.uploadImage(file, { kind: 'library' })}
                      />
                    </div>
                  ) : id === 'advanced' ? (
                    <div className="studio-advanced">
                      {advanced.map(([section, title]) => (
                        <details key={section}>
                          <summary>
                            {title}
                            {section === 'examples' && editor.draft!.mode === 'character'
                              ? t(' (필수)')
                              : ''}
                          </summary>
                          <div data-editor-section={section} tabIndex={-1}>
                            {fields(section)}
                          </div>
                        </details>
                      ))}
                    </div>
                  ) : (
                    <div data-editor-section={id} tabIndex={-1}>
                      {fields(id)}
                      {id === 'basic' && (
                        <GalleryFields
                          draft={editor.draft!}
                          change={editor.change}
                          client={client}
                        />
                      )}
                    </div>
                  ),
              }))}
            />
            <div className="studio-step-actions">
              {tab !== 'basic' && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    changeStep(steps[Math.max(0, steps.findIndex((s) => s[0] === tab) - 1)][0])
                  }
                >
                  {t('이전')}
                </Button>
              )}
              {tab !== 'preview' && (
                <Button
                  onClick={() => changeStep(steps[steps.findIndex((s) => s[0] === tab) + 1][0])}
                >
                  {t('다음')}
                </Button>
              )}
            </div>
          </fieldset>
          <div className="studio-toolbar">
            <Button variant="ghost" onClick={editor.download}>
              {t('초안 다운로드')}
            </Button>
          </div>
          {editor.work.versions.length > 0 && (
            <StudioInsights
              workId={editor.work.work.id}
              draft={editor.draft}
              enabled={authEnabled}
              disabled={editor.busy || !!editor.recovery}
              onFix={selectSection}
            />
          )}
          <details className="studio-versions">
            <summary>{t('발행 이력 ({length})', { length: editor.work.versions.length })}</summary>
            {editor.work.versions.map((v) => (
              <p key={v.id}>
                {t('버전 {version} · {value}', {
                  version: v.version,
                  value: new Date(v.createdAt).toLocaleString(locale()),
                })}
              </p>
            ))}
          </details>
        </>
      )}
    </Page>
  );
}
