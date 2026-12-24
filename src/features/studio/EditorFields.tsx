import { t } from '../../shared/language';
import type { ReactNode } from 'react';
import type { ImageTarget } from './ImageField';
import { Button } from '../../ui';
import { Text, Line, Group, Check } from './Fields';
import type { StudioDraft } from './types';
/** Three optional directions; clearing all of them removes the setting. */
function Directions({
  value,
  onChange,
}: {
  value?: string[];
  onChange: (list: string[] | undefined) => void;
}) {
  return (
    <>
      {[0, 1, 2].map((n) => (
        <Line
          key={n}
          label={t('추천 답변 방향 {value}', { value: n + 1 })}
          value={value?.[n] ?? ''}
          max={100}
          onChange={(text) => {
            const list = [0, 1, 2].map((i) => (i === n ? text : (value?.[i] ?? '')));
            onChange(list.some(Boolean) ? list : undefined);
          }}
        />
      ))}
    </>
  );
}
export function EditorFields({
  tab,
  draft: d,
  change,
  renderImage,
}: {
  tab: string;
  draft: StudioDraft;
  change: (fn: (d: StudioDraft) => void) => void;
  renderImage?: (target: ImageTarget, label: string, url: string | null) => ReactNode;
}) {
  const s = d.publicSnapshot,
    p = d.privateConfig;
  const edit = (fn: (d: StudioDraft) => void) => change(fn);
  const editGuide = (
    episodeId: string,
    fn: (guide: NonNullable<StudioDraft['privateConfig']['episodeGuides']>[number]) => void,
  ) =>
    edit((d) => {
      const list = (d.privateConfig.episodeGuides ??= []);
      let guide = list.find((x) => x.episodeId === episodeId);
      if (!guide) {
        guide = { episodeId, direction: '' };
        list.push(guide);
      }
      fn(guide);
    });
  if (tab === 'basic')
    return (
      <>
        <Line
          field="title"
          label={t('작품 이름')}
          value={d.title}
          max={30}
          onChange={(v) =>
            edit((d) => {
              d.title = v;
            })
          }
        />
        {renderImage?.({ kind: 'cover' }, t('표지 이미지'), d.coverUrl)}
        <label className="studio-field">
          {t('이야기 구성')}
          <select
            value={d.mode}
            onChange={(e) =>
              edit((d) => {
                d.mode = e.target.value as StudioDraft['mode'];
              })
            }
          >
            <option value="story">{t('스토리')}</option>
            <option value="character">{t('한 인물과 대화')}</option>
          </select>
        </label>
        <Text
          field="systemPrompt"
          label={t('이야기 방향 (비공개)')}
          value={p.systemPrompt}
          max={8000}
          onChange={(v) =>
            edit((d) => {
              d.privateConfig.systemPrompt = v;
            })
          }
        />
        <p className="studio-help">
          {t(
            "늘 맞는 규칙과 세계만 적어 주세요. '오늘 처음 만났다'처럼 곧 바뀔 일은 시작 상황에, 성격과 말투는 등장인물에 적어요. 하지 말라는 말보다 대신 할 행동을 적으면 AI가 더 잘 따라요.",
          )}
        </p>
        <Line
          label={t('한 줄 소개')}
          value={s.tagline}
          onChange={(v) =>
            edit((d) => {
              d.publicSnapshot.tagline = v;
            })
          }
        />
        <Text
          label={t('상세 소개')}
          value={d.description}
          max={2000}
          onChange={(v) =>
            edit((d) => {
              d.description = v;
            })
          }
        />
        <Line
          label={t('태그 (쉼표로 구분)')}
          value={d.tags.join(',')}
          max={500}
          onChange={(v) =>
            edit((d) => {
              d.tags = v.split(',');
            })
          }
        />
        <Check
          label={t('작품에 내 프로필 닉네임 표시')}
          value={d.showCreator === true}
          onChange={(value) =>
            edit((d) => {
              d.showCreator = value;
            })
          }
        />
        <Text
          label={t('플레이 가이드')}
          value={s.playGuide}
          max={1500}
          onChange={(v) =>
            edit((d) => {
              d.publicSnapshot.playGuide = v;
            })
          }
        />
      </>
    );
  if (tab === 'prompt')
    return (
      <Text
        label={t('메인 프롬프트')}
        value={p.systemPrompt}
        max={8000}
        onChange={(v) =>
          edit((d) => {
            d.privateConfig.systemPrompt = v;
          })
        }
      />
    );
  if (tab === 'characters')
    return (
      <>
        {s.characters.map((c, i) => {
          const cfg = p.characterSettings.find((x) => x.characterId === c.id) ?? {
            description: '',
            speechStyle: '',
          };
          return (
            <Group
              key={c.id}
              title={t('인물 {value}', { value: i + 1 })}
              onRemove={() =>
                edit((d) => {
                  d.publicSnapshot.characters.splice(i, 1);
                  d.privateConfig.characterSettings = d.privateConfig.characterSettings.filter(
                    (x) => x.characterId !== c.id,
                  );
                })
              }
            >
              <Line
                field={`characters.${i}.name`}
                label={t('이름')}
                value={c.name}
                max={50}
                onChange={(v) =>
                  edit((d) => {
                    d.publicSnapshot.characters[i].name = v;
                  })
                }
              />
              {renderImage?.(
                { kind: 'character', id: c.id },
                t('{value} 이미지', { value: c.name || t('등장인물') }),
                c.imageUrl,
              )}
              <Line
                label={t('한 줄 소개 (공개)')}
                value={c.caption ?? ''}
                max={200}
                onChange={(value) =>
                  edit((d) => {
                    d.publicSnapshot.characters[i].caption = value;
                  })
                }
              />
              <Text
                label={t('소개 (비공개)')}
                value={cfg.description}
                max={1500}
                onChange={(v) =>
                  edit((d) => {
                    const settings = d.privateConfig.characterSettings;
                    let row = settings.find((x) => x.characterId === c.id);
                    if (!row) {
                      row = { characterId: c.id, description: '', speechStyle: '' };
                      settings.push(row);
                    }
                    row.description = v;
                  })
                }
              />
              <p className="studio-help">
                {t(
                  "'다정하다' 대신 '상대가 다치면 말보다 약부터 찾는다'처럼 행동으로 적어요. 원하는 것, 두려워하는 것, 넘지 않는 선도 한 줄씩 적어요. 비밀에는 누가 모르는지와 겉으로 보이는 단서를 함께 적어 주세요.",
                )}
              </p>
              <Text
                field={`characters.${i}.speechStyle`}
                label={t('말투')}
                value={cfg.speechStyle}
                max={1500}
                onChange={(v) =>
                  edit((d) => {
                    const settings = d.privateConfig.characterSettings;
                    let row = settings.find((x) => x.characterId === c.id);
                    if (!row) {
                      row = { characterId: c.id, description: '', speechStyle: '' };
                      settings.push(row);
                    }
                    row.speechStyle = v;
                  })
                }
              />
            </Group>
          );
        })}
        <Button
          disabled={s.characters.length >= 50}
          onClick={() =>
            edit((d) => {
              const id = crypto.randomUUID();
              d.publicSnapshot.characters.push({ id, name: '', imageUrl: null });
              d.privateConfig.characterSettings.push({
                characterId: id,
                description: '',
                speechStyle: '',
              });
            })
          }
        >
          {t('인물 추가')}
        </Button>
      </>
    );
  if (tab === 'openings')
    return (
      <>
        {s.openings.map((o, i) => (
          <Group
            key={o.id}
            title={t('시작 {value}', { value: i + 1 })}
            onRemove={() =>
              edit((d) => {
                d.publicSnapshot.openings.splice(i, 1);
                d.privateConfig.openingContexts = d.privateConfig.openingContexts.filter(
                  (x) => x.openingId !== o.id,
                );
              })
            }
          >
            <Line
              field={`openings.${i}.title`}
              label={t('시작 이름')}
              value={o.title}
              onChange={(v) =>
                edit((d) => {
                  d.publicSnapshot.openings[i].title = v;
                })
              }
            />
            {renderImage?.(
              { kind: 'opening', id: o.id },
              t('{value} 이미지', { value: o.title || t('시작 상황') }),
              o.imageUrl ?? null,
            )}
            <Text
              field={`openings.${i}.prologue`}
              label={t('프롤로그 (공개)')}
              value={o.prologue}
              max={1500}
              onChange={(v) =>
                edit((d) => {
                  d.publicSnapshot.openings[i].prologue = v;
                })
              }
            />
            <Text
              label={t('숨김 시작 상황')}
              value={p.openingContexts.find((x) => x.openingId === o.id)?.hiddenContext ?? ''}
              max={2000}
              onChange={(v) =>
                edit((d) => {
                  const existing = d.privateConfig.openingContexts.find(
                    (x) => x.openingId === o.id,
                  );
                  if (existing) existing.hiddenContext = v;
                  else d.privateConfig.openingContexts.push({ openingId: o.id, hiddenContext: v });
                })
              }
            />
            <p className="studio-help">
              {t(
                '첫 대사는 앞으로 나올 답변의 견본이에요. 원하는 길이와 문체로 쓰고, 독자의 말이나 마음은 대신 쓰지 않아요. 독자가 답할 말이 떠오르는 곳에서 멈춰 주세요.',
              )}
            </p>
            <Text
              label={t('첫 대사')}
              value={o.firstMessage}
              max={500}
              onChange={(v) =>
                edit((d) => {
                  d.publicSnapshot.openings[i].firstMessage = v;
                })
              }
            />
            {[0, 1, 2].map((n) => (
              <Line
                key={n}
                label={t('추천 답변 {value}', { value: n + 1 })}
                value={o.suggestedReplies[n] ?? ''}
                max={200}
                onChange={(v) =>
                  edit((d) => {
                    const replies = d.publicSnapshot.openings[i].suggestedReplies;
                    while (replies.length < 3) replies.push('');
                    replies[n] = v;
                  })
                }
              />
            ))}
          </Group>
        ))}
        <Button
          data-editor-field="openings.add"
          disabled={s.openings.length >= 5}
          onClick={() =>
            edit((d) => {
              d.publicSnapshot.openings.push({
                id: crypto.randomUUID(),
                title: '',
                prologue: '',
                firstMessage: '',
                suggestedReplies: [],
              });
            })
          }
        >
          {t('시작 추가')}
        </Button>
      </>
    );
  if (tab === 'episodes') {
    const episodes = s.episodes ?? [],
      guides = p.episodeGuides ?? [];
    return (
      <>
        <p className="studio-help">
          {t(
            '이야기를 회차로 나누면 독자 화면에 진행 바와 이번 화 목표가 보여요. AI는 목표 쪽으로 이야기를 이끌고, 목표에 닿으면 다음 화로 넘어가요. 회차를 비워 두면 기존처럼 자유롭게 진행돼요.',
          )}
        </p>
        {!episodes.length && (
          <>
            <p className="studio-help">
              {t(
                '회차가 없는 작품은 아래 방향이 이야기 내내 추천 답변에 쓰여요. 어느 장면에서나 어울리는 말이나 행동으로 적어 주세요. 비워 두면 AI가 알아서 만들어요.',
              )}
            </p>
            <Directions
              value={p.suggestions}
              onChange={(list) =>
                edit((d) => {
                  if (list) d.privateConfig.suggestions = list;
                  else delete d.privateConfig.suggestions;
                })
              }
            />
          </>
        )}
        {episodes.map((ep, i) => (
          <Group
            key={ep.id}
            title={t('{value}화', { value: i + 1 })}
            onRemove={() =>
              edit((d) => {
                d.publicSnapshot.episodes!.splice(i, 1);
                d.privateConfig.episodeGuides = (d.privateConfig.episodeGuides ?? []).filter(
                  (x) => x.episodeId !== ep.id,
                );
              })
            }
          >
            <Line
              field={`episodes.${i}.title`}
              label={t('회차 이름 (공개)')}
              value={ep.title}
              max={60}
              onChange={(v) =>
                edit((d) => {
                  d.publicSnapshot.episodes![i].title = v;
                })
              }
            />
            <Line
              field={`episodes.${i}.goal`}
              label={t('이번 화 목표 (공개)')}
              value={ep.goal}
              max={300}
              onChange={(v) =>
                edit((d) => {
                  d.publicSnapshot.episodes![i].goal = v;
                })
              }
            />
            <Text
              field={`episodes.${i}.direction`}
              label={t('진행 방향 (비공개) — 이 화에서 일어날 일, 목표 달성으로 볼 순간')}
              value={guides.find((x) => x.episodeId === ep.id)?.direction ?? ''}
              max={2000}
              onChange={(v) =>
                editGuide(ep.id, (guide) => {
                  guide.direction = v;
                })
              }
            />
            <p className="studio-help">
              {t(
                '독자가 이 화에서 추천 답변을 누르면 AI가 아래 방향을 장면에 맞는 말이나 행동으로 바꿔 보여줘요. 비워 두면 AI가 알아서 만들어요. 독자가 짐작할 수 있으니 결말은 적지 마세요.',
              )}
            </p>
            <Directions
              value={guides.find((x) => x.episodeId === ep.id)?.suggestions}
              onChange={(list) =>
                editGuide(ep.id, (guide) => {
                  if (list) guide.suggestions = list;
                  else delete guide.suggestions;
                })
              }
            />
            <Check
              label={t('마지막 회차 (끝나면 엔딩으로)')}
              value={ep.final === true}
              onChange={(v) =>
                edit((d) => {
                  const e = d.publicSnapshot.episodes![i];
                  if (v) e.final = true;
                  else delete e.final;
                })
              }
            />
            <Check
              label={t('이 화 끝에 갈림길 두기')}
              value={!!ep.choice}
              onChange={(v) =>
                edit((d) => {
                  const e = d.publicSnapshot.episodes![i];
                  if (v)
                    e.choice = {
                      prompt: '',
                      options: [
                        { id: crypto.randomUUID(), label: '' },
                        { id: crypto.randomUUID(), label: '' },
                      ],
                    };
                  else delete e.choice;
                })
              }
            />
            {ep.choice && (
              <div className="studio-choice">
                <Line
                  label={t('갈림길 질문 (공개)')}
                  value={ep.choice.prompt}
                  max={200}
                  onChange={(v) =>
                    edit((d) => {
                      d.publicSnapshot.episodes![i].choice!.prompt = v;
                    })
                  }
                />
                {ep.choice.options.map((option, n) => (
                  <div className="studio-choice-option" key={option.id}>
                    <Line
                      label={t('선택지 {value}', { value: n + 1 })}
                      value={option.label}
                      max={80}
                      onChange={(v) =>
                        edit((d) => {
                          d.publicSnapshot.episodes![i].choice!.options[n].label = v;
                        })
                      }
                    />
                    <label className="studio-field">
                      {t('고르면 이어질 회차')}
                      <select
                        value={option.next ?? ''}
                        onChange={(e) =>
                          edit((d) => {
                            const o = d.publicSnapshot.episodes![i].choice!.options[n];
                            if (e.target.value) o.next = e.target.value;
                            else delete o.next;
                          })
                        }
                      >
                        <option value="">{t('다음 회차 (순서대로)')}</option>
                        {episodes
                          .filter((x) => x.id !== ep.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {t('{value}화 {title}', {
                                value: episodes.indexOf(x) + 1,
                                title: x.title,
                              })}
                            </option>
                          ))}
                      </select>
                    </label>
                    {ep.choice!.options.length > 2 && (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          edit((d) => {
                            d.publicSnapshot.episodes![i].choice!.options.splice(n, 1);
                          })
                        }
                      >
                        {t('선택지 삭제')}
                      </Button>
                    )}
                  </div>
                ))}
                {ep.choice.options.length < 4 && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      edit((d) => {
                        d.publicSnapshot.episodes![i].choice!.options.push({
                          id: crypto.randomUUID(),
                          label: '',
                        });
                      })
                    }
                  >
                    {t('선택지 추가')}
                  </Button>
                )}
              </div>
            )}
          </Group>
        ))}
        <h3 className="studio-subhead">{t('상태 값')}</h3>
        <p className="studio-help">
          {t(
            '신뢰도·단서처럼 이야기 내내 쌓이는 숫자예요. 독자 화면에 막대로 보이고, AI는 이야기 흐름에 맞을 때만 바꿀 수 있어요. 엔딩 조건에 쓸 수 있어요.',
          )}
        </p>
        {(s.stats ?? []).map((st, n) => (
          <Group
            key={n}
            title={st.label || t('상태 값 {value}', { value: n + 1 })}
            onRemove={() =>
              edit((d) => {
                d.publicSnapshot.stats!.splice(n, 1);
              })
            }
          >
            <Line
              field={`stats.${n}.label`}
              label={t('이름 (공개)')}
              value={st.label}
              max={20}
              onChange={(v) =>
                edit((d) => {
                  d.publicSnapshot.stats![n].label = v;
                })
              }
            />
            <div className="studio-stat-range">
              {(['initial', 'min', 'max'] as const).map((key) => (
                <label key={key} className="studio-field">
                  {{ initial: t('시작값'), min: t('최소'), max: t('최대') }[key]}
                  <input
                    type="number"
                    min={-100}
                    max={100}
                    value={st[key]}
                    onChange={(e) =>
                      edit((d) => {
                        d.publicSnapshot.stats![n][key] = Math.round(Number(e.target.value) || 0);
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </Group>
        ))}
        <Button
          variant="secondary"
          disabled={(s.stats ?? []).length >= 6}
          onClick={() =>
            edit((d) => {
              const list = (d.publicSnapshot.stats ??= []);
              let n = list.length + 1;
              while (list.some((x) => x.id === `stat${n}`)) n++;
              list.push({ id: `stat${n}`, label: '', initial: 0, min: 0, max: 5 });
            })
          }
        >
          {t('상태 값 추가')}
        </Button>
        <Button
          data-editor-field="episodes.add"
          disabled={episodes.length >= 20}
          onClick={() =>
            edit((d) => {
              (d.publicSnapshot.episodes ??= []).push({
                id: crypto.randomUUID(),
                title: '',
                goal: '',
              });
            })
          }
        >
          {t('회차 추가')}
        </Button>
      </>
    );
  }
  if (tab === 'examples')
    return (
      <>
        <p className="studio-help">
          {t(
            '평소, 당황, 거절, 화해처럼 상황이 다른 3~4개를 적고 첫마디를 서로 다르게 써 주세요. AI는 설명보다 예시를 더 많이 따라 해요.',
          )}
        </p>
        {p.examples.map((e, i) => (
          <Group
            key={i}
            title={t('예시 {value}', { value: i + 1 })}
            onRemove={() =>
              edit((d) => {
                d.privateConfig.examples.splice(i, 1);
              })
            }
          >
            <Text
              field={`examples.${i}.user`}
              label={t('사용자')}
              value={e.user}
              max={1000 - e.assistant.length}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.examples[i].user = v;
                })
              }
            />
            <Text
              field={`examples.${i}.assistant`}
              label={t('답변')}
              value={e.assistant}
              max={1000 - e.user.length}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.examples[i].assistant = v;
                })
              }
            />
          </Group>
        ))}
        <Button
          data-editor-field="examples.add"
          disabled={p.examples.length >= 10}
          onClick={() =>
            edit((d) => {
              d.privateConfig.examples.push({ user: '', assistant: '' });
            })
          }
        >
          {t('예시 추가')}
        </Button>
      </>
    );
  if (tab === 'lorebook')
    return (
      <>
        <p className="studio-help">
          {t(
            '키워드가 최근 대화에 나오면 AI가 그 설정을 읽어요. 이름이나 장소 같은 고유명사를 키워드로 쓰고, 그 항목만 읽어도 뜻이 통하게 짧게 적어 주세요. 아직 밝혀지면 안 되는 비밀은 다른 항목으로 나눠요.',
          )}
        </p>
        {p.lorebook.map((l, i) => (
          <Group
            key={l.id}
            title={t('설정 {value}', { value: i + 1 })}
            onRemove={() =>
              edit((d) => {
                d.privateConfig.lorebook.splice(i, 1);
              })
            }
          >
            <Line
              field={`lorebook.${i}.category`}
              label={t('카테고리')}
              value={l.category}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.lorebook[i].category = v;
                })
              }
            />
            <Line
              field={`lorebook.${i}.keywords`}
              label={t('키워드 (쉼표로 구분)')}
              value={l.keywords.join(',')}
              max={1000}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.lorebook[i].keywords = v.split(',');
                })
              }
            />
            <Text
              field={`lorebook.${i}.content`}
              label={t('내용')}
              value={l.content}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.lorebook[i].content = v;
                })
              }
            />
            <label className="studio-field">
              {t('우선순위')}
              <input
                type="number"
                min={0}
                max={100}
                value={l.priority}
                onChange={(e) =>
                  edit((d) => {
                    d.privateConfig.lorebook[i].priority = Number(e.target.value);
                  })
                }
              />
            </label>
            <Check
              label={t('숨김')}
              value={l.hidden}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.lorebook[i].hidden = v;
                })
              }
            />
            <Check
              label={t('상시')}
              value={l.alwaysOn}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.lorebook[i].alwaysOn = v;
                })
              }
            />
          </Group>
        ))}
        <Button
          disabled={p.lorebook.length >= 100}
          onClick={() =>
            edit((d) => {
              d.privateConfig.lorebook.push({
                id: crypto.randomUUID(),
                category: '',
                keywords: [],
                content: '',
                hidden: true,
                priority: 0,
                alwaysOn: false,
              });
            })
          }
        >
          {t('설정 추가')}
        </Button>
      </>
    );
  if (tab === 'status')
    return (
      <>
        <Text
          label={t('상태창 템플릿')}
          value={p.statusTemplate}
          onChange={(v) =>
            edit((d) => {
              d.privateConfig.statusTemplate = v;
            })
          }
        />
        <p className="studio-help">
          {t(
            "분량은 '300~600자'처럼 범위로 적어요. 상태창은 답변 맨 끝에 한 번만 두고, 값은 이야기에서 결과가 나왔을 때만 바꾸게 적어 주세요.",
          )}
        </p>
        <Text
          label={t('출력 규칙')}
          value={p.outputRules}
          onChange={(v) =>
            edit((d) => {
              d.privateConfig.outputRules = v;
            })
          }
        />
      </>
    );
  if (tab === 'endings')
    return (
      <>
        {p.endings.map((e, i) => (
          <Group
            key={e.id}
            title={t('엔딩 {value}', { value: i + 1 })}
            onRemove={() =>
              edit((d) => {
                d.privateConfig.endings.splice(i, 1);
              })
            }
          >
            <Line
              field={`endings.${i}.title`}
              label={t('엔딩 이름')}
              value={e.title}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.endings[i].title = v;
                })
              }
            />
            <Text
              field={`endings.${i}.condition`}
              label={t('조건 (비공개)')}
              max={2000}
              value={e.condition}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.endings[i].condition = v;
                })
              }
            />
            <Text
              field={`endings.${i}.text`}
              label={t('엔딩 내용')}
              max={2000}
              value={e.text}
              onChange={(v) =>
                edit((d) => {
                  d.privateConfig.endings[i].text = v;
                })
              }
            />
            {(() => {
              const options = (s.episodes ?? []).flatMap((ep) =>
                (ep.choice?.options ?? []).map((o) => ({ ...o, episode: ep.title })),
              );
              const stats = s.stats ?? [];
              if (!options.length && !stats.length) return null;
              const rule = e.rule ?? {};
              const setRule = (fn: (r: NonNullable<typeof e.rule>) => void) =>
                edit((d) => {
                  const target = d.privateConfig.endings[i];
                  const r = target.rule ?? {};
                  fn(r);
                  if (!r.choices?.length && !r.stats?.length) delete target.rule;
                  else target.rule = r;
                });
              return (
                <div className="studio-ending-rule">
                  <p className="studio-help">
                    {t(
                      '회차형 작품은 마지막 회차가 끝날 때 서버가 이 조건으로 엔딩을 정해요. 조건이 없는 엔딩은 어느 조건에도 안 맞을 때 나와요.',
                    )}
                  </p>
                  {options.map((o) => (
                    <Check
                      key={o.id}
                      label={t('선택: {value} · {episode}', {
                        value: o.label || t('(이름 없음)'),
                        episode: o.episode,
                      })}
                      value={!!rule.choices?.includes(o.id)}
                      onChange={(v) =>
                        setRule((r) => {
                          r.choices = (r.choices ?? []).filter((x) => x !== o.id);
                          if (v) r.choices.push(o.id);
                        })
                      }
                    />
                  ))}
                  {stats.map((st) => {
                    const cond = rule.stats?.find((c) => c.id === st.id);
                    return (
                      <label key={st.id} className="studio-field">
                        {t('{value} 최소값 (비우면 조건 없음)', { value: st.label || st.id })}
                        <input
                          type="number"
                          value={cond?.min ?? ''}
                          onChange={(ev) =>
                            setRule((r) => {
                              r.stats = (r.stats ?? []).filter((c) => c.id !== st.id);
                              if (ev.target.value !== '')
                                r.stats.push({
                                  id: st.id,
                                  min: Math.round(Number(ev.target.value)),
                                });
                            })
                          }
                        />
                      </label>
                    );
                  })}
                </div>
              );
            })()}
          </Group>
        ))}
        <Button
          disabled={p.endings.length >= 10}
          onClick={() =>
            edit((d) => {
              d.privateConfig.endings.push({
                id: crypto.randomUUID(),
                title: '',
                condition: '',
                text: '',
                imageUrl: null,
              });
            })
          }
        >
          {t('엔딩 추가')}
        </Button>
      </>
    );
  return null;
}
