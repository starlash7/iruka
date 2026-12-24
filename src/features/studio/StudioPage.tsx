import { locale, t } from '../../shared/language';
import { useEffect, useMemo, useState } from 'react';
import { Page, Button } from '../../ui';
import type { RoutePageProps } from '../../routes/paths';
import { createStudioClient } from './client';
import { makeDraft } from './draft';
import './studio.css';
import { StudioSession } from './StudioSession';
import { StoredImage } from './ImageField';
import { BookOpen, Plus, ArrowUpRight } from 'lucide-react';
import { StateArtwork } from '../../ui/StateArtwork';
import { SettlementPanel } from './SettlementPanel';
import { InsightsOverview } from './InsightsOverview';
import '../wallet/wallet.css';
export default function StudioPage({ authEnabled = false }: RoutePageProps) {
  return (
    <StudioSession enabled={authEnabled}>
      {(identity) => <StudioList key={identity} authEnabled={authEnabled} />}
    </StudioSession>
  );
}
function StudioList({ authEnabled }: { authEnabled: boolean }) {
  const client = useMemo(() => createStudioClient(authEnabled), [authEnabled]);
  const [works, setWorks] = useState<Awaited<ReturnType<typeof client.list>>>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('all'),
    [query, setQuery] = useState('');
  const visible = works.filter(
    (work) =>
      (filter === 'all' || (filter === 'published' ? work.published : !work.published)) &&
      work.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const [listFailed, setListFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setListFailed(false);
    client
      .list()
      .then((v) => {
        if (active) setWorks(v);
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setListFailed(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, revision]);
  async function createWork() {
    setCreating(true);
    setError('');
    try {
      const work = await client.save(makeDraft());
      window.location.assign(`/studio/${work.work.id}`);
    } catch (e) {
      setError((e as Error).message);
      setCreating(false);
    }
  }
  return (
    <Page
      className="studio-list-page"
      title={t('내 작품')}
      description={t('상상한 세계를 한 장면씩 완성해 보세요.')}
      actions={
        <Button disabled={!authEnabled || creating || loading} onClick={createWork}>
          <Plus size={18} />
          {creating ? t('만드는 중…') : t('새 작품')}
        </Button>
      }
    >
      {error && (
        <div role="alert">
          <p>{error}</p>
          {listFailed && (
            <Button variant="secondary" onClick={() => setRevision((value) => value + 1)}>
              {t('다시 시도')}
            </Button>
          )}
        </div>
      )}
      {loading && <p role="status">{t('불러오는 중…')}</p>}
      {!loading && works.some((work) => work.published) && (
        <>
          <InsightsOverview enabled={authEnabled} />
          <SettlementPanel enabled={authEnabled} />
        </>
      )}
      {!loading && !error && !works.length && (
        <StudioEmpty
          title={t('첫 작품을 만들어 보세요')}
          description={t('캐릭터 또는 스토리로 시작할 수 있어요.')}
        />
      )}
      <div className="studio-list-controls">
        <div className="studio-status-filter" aria-label={t('작품 상태')}>
          {[
            ['all', t('전체')],
            ['published', t('발행됨')],
            ['draft', t('초안')],
          ].map(([value, label]) => (
            <Button
              key={value}
              variant="ghost"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <label className="studio-field">
          {t('내 작품 검색')}
          <input
            type="search"
            value={query}
            maxLength={100}
            placeholder={t('작품 이름')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      {!loading && !error && !!works.length && !visible.length && (
        <StudioEmpty
          title={t('조건에 맞는 작품이 없어요')}
          description={t('검색어나 작품 상태를 바꿔 보세요.')}
        />
      )}
      <div className="studio-work-list">
        {visible.map((w) => (
          <a className="studio-work" key={w.id} href={`/studio/${encodeURIComponent(w.id)}`}>
            <div className="studio-work-cover">
              {w.coverUrl ? (
                <StoredImage url={w.coverUrl} alt="" client={client} />
              ) : (
                <span>
                  <BookOpen size={26} />
                  {t('표지 없음')}
                </span>
              )}
            </div>
            <div className="studio-work-copy">
              <span className="studio-work-state">{w.published ? t('발행됨') : t('초안')}</span>
              <h2>{w.title || t('제목 없는 작품')}</h2>
              {w.updatedAt && (
                <time dateTime={w.updatedAt}>
                  {t('{value} 수정', { value: new Date(w.updatedAt).toLocaleDateString(locale()) })}
                </time>
              )}
              <span className="studio-work-edit">
                {t('편집하기')}
                <ArrowUpRight size={16} />
              </span>
            </div>
          </a>
        ))}
      </div>
    </Page>
  );
}

function StudioEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="studio-empty" role="status">
      <StateArtwork kind="studio" />
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}
