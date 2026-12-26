import { t } from '../../shared/language';
import { useState } from 'react';
import { Button, Select } from '../../ui';
import { Check } from './Fields';
import { Line } from './Fields';
import type { StudioAsset, StudioDraft } from './types';
import { ImageField, StoredImage } from './ImageField';
import type { StudioClient } from './client';
import { BatchImages } from './BatchImages';
import { getAssetSlots, isImageReferenced, bindDraftAsset } from './assetSlots';
export { getAssetSlots } from './assetSlots';
export function AssetFields({
  assets,
  draft,
  add,
  change,
  client,
  upload,
  uploadNew,
}: {
  assets: StudioAsset[];
  draft: StudioDraft;
  add: (code: string, label: string) => Promise<void>;
  change: (fn: (d: StudioDraft) => void) => void;
  client: StudioClient;
  upload: (file: File, assetId: string) => Promise<void>;
  uploadNew: (file: File) => Promise<void>;
}) {
  const [code, setCode] = useState(''),
    [label, setLabel] = useState(''),
    [notice, setNotice] = useState(''),
    [query, setQuery] = useState(''),
    [filter, setFilter] = useState('all'),
    [selectedCode, setSelectedCode] = useState(''),
    [placement, setPlacement] = useState('cover');
  const suggest = () => {
    let n = 1;
    while (assets.some((a) => a.code === `YN_${n}`)) n++;
    return `YN_${n}`;
  };
  const slots = getAssetSlots(assets, draft),
    visible = slots.filter(
      ({ asset, selected }) =>
        `${asset.code} ${asset.label}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()) &&
        (filter === 'all' ||
          (filter === 'used' ? !!selected : filter === 'unused' ? !selected : !asset.url)),
    );
  const current = visible.find((item) => item.asset.code === selectedCode) ?? visible[0];
  const bind = (d: StudioDraft, a: StudioAsset) => {
    const previous = assets.find(
      (item) => item.id === d.assets?.find((binding) => binding.code === a.code)?.id,
    );
    bindDraftAsset(d, a, previous?.url);
  };
  async function copy(a: StudioAsset) {
    try {
      await navigator.clipboard.writeText(`{{img:${a.code}}}`);
      setNotice(t('이미지 코드를 복사했어요.'));
    } catch {
      setNotice(t('표시된 코드를 선택해 복사해 주세요.'));
    }
  }
  function connect(a: StudioAsset) {
    if (!a.url) return;
    change((d) => {
      bind(d, a);
      if (placement === 'cover') d.coverUrl = a.url;
      else if (placement.startsWith('character:')) {
        const c = d.publicSnapshot.characters.find((item) => item.id === placement.slice(10));
        if (c) c.imageUrl = a.url;
      } else {
        const o = d.publicSnapshot.openings.find((item) => item.id === placement.slice(8));
        if (o) o.imageUrl = a.url;
      }
    });
    setNotice(t('초안에 이미지를 연결했어요.'));
  }
  return (
    <>
      <BatchImages upload={uploadNew} />
      <details className="studio-code-register">
        <summary>{t('빈 이미지 코드 등록')}</summary>
        <Line label={t('이미지 코드')} value={code || suggest()} max={64} onChange={setCode} />
        <Line label={t('이미지 설명')} value={label} max={200} onChange={setLabel} />
        <Button
          disabled={assets.length >= 200}
          onClick={() =>
            void add(code || suggest(), label)
              .then(() => {
                setSelectedCode(code || suggest());
                setCode('');
                setLabel('');
              })
              .catch(() => {})
          }
        >
          {t('코드 등록')}
        </Button>
      </details>
      <div className="studio-list-controls">
        <label className="ui-field">
          {t('이미지 검색')}
          <input
            type="search"
            value={query}
            maxLength={200}
            placeholder={t('코드 또는 설명')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <Select
          label={t('사용 상태')}
          options={[
            { value: 'all', label: t('전체') },
            { value: 'used', label: t('사용 중') },
            { value: 'unused', label: t('미사용') },
            { value: 'empty', label: t('미업로드') },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <p role="status">
        {notice ||
          t('{length}개 코드 · 이전 교체본을 포함한 이미지 {length2} / 200개', {
            length: visible.length,
            length2: assets.length,
          })}
      </p>
      <div className="studio-image-library">
        <div className="studio-image-overview" aria-label={t('등록 이미지')}>
          {visible.map(({ asset: a, selected }) => (
            <button
              type="button"
              key={a.code}
              aria-pressed={current?.asset.code === a.code}
              aria-label={t('{value} 이미지 관리', { value: a.label || a.code })}
              onClick={() => setSelectedCode(a.code)}
            >
              {a.url ? (
                <StoredImage url={a.url} alt="" client={client} />
              ) : (
                <span className="studio-empty-thumbnail">{t('미업로드')}</span>
              )}
              <strong>{a.label || a.code}</strong>
              <small>{selected ? t('사용 중') : t('미사용')}</small>
            </button>
          ))}
        </div>
        {!visible.length ? (
          <p className="studio-image-empty">
            {t('조건에 맞는 이미지가 없어요. 파일을 등록하거나 검색 조건을 바꿔 보세요.')}
          </p>
        ) : (
          current && (
            <section className="studio-code-slot" key={current.asset.code}>
              <Check
                label={<code>{`{{img:${current.asset.code}}}`}</code>}
                value={!!current.selected}
                disabled={isImageReferenced(draft, current.asset.url)}
                onChange={(on) =>
                  change((d) => {
                    if (on) bind(d, current.asset);
                    else
                      d.assets = (d.assets ?? []).filter(
                        (item) => item.code !== current.asset.code,
                      );
                  })
                }
              />
              {isImageReferenced(draft, current.asset.url) && (
                <small>{t('표지·인물·시작 상황·갤러리에 연결된 이미지는 사용을 유지해요.')}</small>
              )}
              <ImageField
                label={current.asset.label || t('코드 이미지')}
                value={current.asset.url}
                client={client}
                onUpload={(file) => upload(file, current.asset.id)}
              />
              <div className="studio-toolbar">
                <Button variant="secondary" onClick={() => void copy(current.asset)}>
                  {t('코드 복사')}
                </Button>
                {current.latest.id !== current.asset.id && (
                  <Button
                    variant="secondary"
                    onClick={() => change((d) => bind(d, current.latest))}
                  >
                    {t('최신 이미지 사용')}
                  </Button>
                )}
              </div>
              {current.asset.url && (
                <>
                  <Select
                    label={t('이미지 연결 위치')}
                    options={[
                      { value: 'cover', label: t('작품 표지') },
                      ...draft.publicSnapshot.characters.map((c) => ({
                        value: `character:${c.id}`,
                        label: c.name || t('등장인물'),
                      })),
                      ...draft.publicSnapshot.openings.map((o) => ({
                        value: `opening:${o.id}`,
                        label: o.title || t('시작 상황'),
                      })),
                    ]}
                    value={placement}
                    onChange={setPlacement}
                  />
                  <Button variant="secondary" onClick={() => connect(current.asset)}>
                    {t('선택한 위치에 사용')}
                  </Button>
                  <Check
                    label={t('공개 작품 갤러리에 표시')}
                    value={
                      !!draft.publicSnapshot.gallery?.some(
                        (item) => item.imageUrl === current.asset.url,
                      )
                    }
                    disabled={
                      !draft.publicSnapshot.gallery?.some(
                        (item) => item.imageUrl === current.asset.url,
                      ) && (draft.publicSnapshot.gallery?.length ?? 0) >= 20
                    }
                    onChange={(on) =>
                      change((d) => {
                        if (on) {
                          bind(d, current.asset);
                          d.publicSnapshot.gallery = [
                            ...(d.publicSnapshot.gallery ?? []),
                            {
                              id: current.asset.id,
                              title: current.asset.label.slice(0, 100),
                              imageUrl: current.asset.url!,
                              introduction: false,
                            },
                          ];
                        } else
                          d.publicSnapshot.gallery = d.publicSnapshot.gallery?.filter(
                            (item) => item.imageUrl !== current.asset.url,
                          );
                      })
                    }
                  />
                  {draft.publicSnapshot.gallery?.some(
                    (item) => item.imageUrl === current.asset.url,
                  ) && (
                    <Check
                      label={t('작품 소개 본문에 배치')}
                      value={
                        draft.publicSnapshot.gallery?.find(
                          (item) => item.imageUrl === current.asset.url,
                        )?.introduction === true
                      }
                      onChange={(on) =>
                        change((d) => {
                          const item = d.publicSnapshot.gallery?.find(
                            (item) => item.imageUrl === current.asset.url,
                          );
                          if (item) item.introduction = on;
                        })
                      }
                    />
                  )}
                </>
              )}
            </section>
          )
        )}
      </div>
    </>
  );
}
