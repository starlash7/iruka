# Architecture

**English** · [한국어](ARCHITECTURE.ko.md)

This document describes how Iruka runs a story: what happens between a reader's message and the next scene, what the story remembers, and what keeps it on the writer's rails. It covers only what is in the code today.

## Overview

<img src="assets/readme-system-en.webp" alt="System architecture. The client calls the edge and the API, the story intelligence layer sits between the API and PostgreSQL, and it talks to the model gateway">

| Layer | Responsibility | Code |
|---|---|---|
| Client | Reading, choices, studio | `src/` |
| API | Sign-in, ownership, rate limits, streaming | `api/`, `server/core`, `server/security` |
| Story engine | Story state, scene brief, output checks | `server/chat/engine` |
| Memory | Notes from past scenes, recall | `server/chat/storyMemory.ts`, `memory.ts`, `summarize.ts` |
| Model layer | One interface over several providers | `server/models` |
| Data | Work versions, message tree, ledger | `server/db`, `migrations`, `supabase/migrations` |

One rule shapes the rest: **the model writes prose, the server keeps the facts.** Episodes, choices, stats and endings are never read back from what a model says it remembers.

## Story intelligence layer

<img src="assets/readme-engine-en.webp" alt="The story intelligence layer. Each reply passes through three stages, understand, direct and check, before the server keeps it and the reader sees it">

A model on its own forgets, rushes to the end and gives away what the writer meant to hide. This layer does the work around it in three stages. **[Understand](../server/chat/engine/understand.ts)** turns the path so far into facts. **[Direct](../server/chat/engine/direct.ts)** gives the reply one job and the material for it. **[Check](../server/chat/engine/check.ts)** decides what is kept and shown. [One turn](../server/chat/index.ts) calls them in that order, with the model in between.

## From message to scene

<img src="assets/architecture-turn-en.webp" alt="One turn in nine steps between the reader, the API, the story engine, the model and PostgreSQL">

1. **Input check.** The message goes through a moderation service before any model sees it.
2. **Claim.** The turn is claimed with an idempotency key, a lease on the chat and a hold on the reader's pearls. A repeated request replays the stored answer.
3. **Story state.** The server walks the selected path of the message tree and folds every recorded step into the current episode, the choices made and the stats.
4. **Scene brief.** The engine assembles the request (below).
5. **Reply.** The chosen model writes the scene. A silent answer is asked for once more.
6. **Output checks.** The whole reply is checked before the reader sees any of it: safety again, then a guard against long copies of the writer's private text. Sentences in which the model plans the scene out loud are taken off; a reply with nothing else is asked for once more.
7. **Settle.** Markers become events (episode closed, stat changed, ending reached), pearls are charged, and the message is saved in one transaction. A failed reply returns the hold.

## The scene brief

<img src="assets/architecture-context-en.webp" alt="What the model reads for one reply, in order: platform rules, story context, lore, recent scenes, the story now, the reader’s message and the direction">

| Part | Content | Changes |
|---|---|---|
| Platform rules | What a model may never do, writing style | Per model |
| Story context | Writer's prompt, characters, always-on lore, examples, opening, persona, reader's memo | Per chat |
| Triggered lore | Lorebook entries whose keywords appear in the last six messages or the new one, up to 1,000 tokens | Per reply |
| Recent scenes | The newest messages, word for word, as many as fit | Per reply |
| Story now | Episode goal and direction, questions the characters have already asked in it, stats, finished episodes and chosen paths, recalled notes | Per reply |
| Direction | What this one reply has to do, such as close the episode or lead into an ending | Per reply |

Text by writers and readers travels as JSON reference data in the user role. It never enters the system role, so a line in a story cannot change the platform's rules. The context budget is 32,000 tokens by the engine's own estimate.

## Memory

<img src="assets/readme-memory-en.webp" alt="Long-term memory. Notes are recorded along each path, the ones a scene needs are recalled in a fixed order, and they go into the next reply">

| Layer | Written by | Lifetime |
|---|---|---|
| Recent scenes | Reader and model | Until they no longer fit |
| Story record | Server | The whole path |
| Long-term notes | Memory keeper, corrected by the reader | The whole path |
| Reader's memo | Reader | Until the reader changes it |

**Recording.** After every six exchanges a background job sends the new stretch, with the notes already kept, to the smallest available model. It returns at most eight notes, each one of four kinds: relationship, promise, fact or event. The newest exchange waits for the next record, because the reader may still redo it. An answer that is not the requested structure is dropped and asked for again, three times at most.

**Updating.** A new note can replace an older one, and a character has one current relationship. Nothing is rewritten in place, so an earlier point of the story still has the notes that were true there.

**Branches.** Each record is anchored to a message. Only records on the selected path are read, so a reader who returns to a fork does not meet memories from the route they left. They come back if the reader does. Copying a chat copies its notes.

**Recall.** Notes share a budget of about 1,800 tokens per reply. The reader's own corrections come first. Up to a third of the room is then kept for whatever shares rare words with the line the reader just wrote, so the promises of a long plot cannot push out what they once said about themselves. Relationships, promises and notes close to the scene follow. Korean is compared by letter pairs because particles change word endings. A story keeps tens of notes, so this runs in memory without an embedding call or a vector index.

**Control.** The reader can open the notes, correct one or delete one. Deleting a note erases its text.

## Story structure

Writers define episodes with a goal, decisions with options, stats with a range, and endings with rules over choices and stats. An episode closes when the goal is reached, or with its sixth reply at the latest. The server picks the ending by evaluating the rules in order. Works are published as versions, and a chat stays on the version it started with.

## Models

Claude, Gemini and GPT adapters share one streaming interface. Each model has its own policy for price, context and writing style, and readers choose among those available. Suggested replies and memory records use the least expensive one. Switching models in the middle of a chat keeps the story, because its state lives on the server.

## Data model

<img src="assets/architecture-data-en.webp" alt="Data model. Messages form a tree, and presentations and memories are tied to a message">

Messages point to their parent, so a chat is a tree and a path is a walk from one message up to the start. Everything a reply caused is stored beside that reply. That is why returning to a fork needs no undo: the server reads the other path and gets its episodes, stats and notes.

## Reliability

- **Turns** are idempotent and leased. A server that stops mid-reply releases the hold on the next maintenance run.
- **Memory jobs** are leased and retried, and never block a reply.
- **Pearls** are an append-only ledger. Each hold, charge and refund has a unique key.
- **Deleted accounts** lose their messages, notes, memos and personas.

## Checking the work

<img src="assets/readme-quality-en.webp" alt="How quality is checked. Every change passes behavior, screen and code checks, and readings with a real model turn into new checks">

`npm run eval` runs core behavior against the real API, an in-memory database and the official manuscripts, with scripted model answers. It answers yes or no, for example whether a promise from the first scene still reaches the model once the scene itself no longer fits. `npm run eval:screens` opens the main screens in a real browser at three widths and two languages. How well a real model follows its brief is judged separately: `npm run eval:live` has the live model read two stories and a different model grade them, after that grader has shown it can tell a broken chat from a good one.

## Measurements

One run of `npm run eval:live -- --live` on 2026-12-24. Two official stories, one Korean and one English, eight messages each. Claude Haiku 5.5, the default model, wrote the replies and Claude Opus 5.6 graded them.

| What | Result |
|---|---|
| Wait for the first words | 3.7 seconds (median), 10.6 seconds (slowest) |
| Text read and written per reply | 7,563 tokens in, 642 out |
| Model cost, at list price | $1.08 per 1,000 replies |
| Replies that arrived complete | 16 of 16, none written twice |
| Yes-or-no questions passed | 10/16 |

**What failed.** In both stories the model described something the reader had not done, and a sentence or two read stiffly. In the English story the last reply gave the wrong reason for refusing a strawberry tart, although the reader had explained it earlier in the same chat.

**How to read this.** The time runs from the request to the first text at the API, with an in-memory database on a developer's computer. It leaves out the reader's network and the content safety service that production calls. The cost leaves out story memory and suggested replies. The run before the latest prompt changes passed 8/16, but two single runs are too few to call that an improvement. The numbers are saved in [latest.json](../eval/live/latest.json), and a check fails when this page says something else.

## With and without the layer

One run of `npm run eval:compare -- --live` on 2026-12-24. Claude Haiku 5.5 wrote on both sides. The side without the layer is one carefully written prompt. It gets everything the writer wrote, how the story runs, the same writing style, the same 32,000 token window, and the number of the current message.

| What | With the layer | Model alone | Difference in points, 95% range | Counted over |
|---|---|---|---|---|
| Reached an ending within 20 messages | 100% | 88.3% | +5 to +20 | 60 playthroughs per side |
| Reached the ending the writer's rules call for | 100% | 83.3% | +8.3 to +26.7 | 60 playthroughs per side |
| Showed no private notes and no talk about the machinery | 96.7% | 100% | -8.3 to 0, not clear | 60 playthroughs per side |
| Remembered what the reader said at the start | 70% | 5% | +30 to +90 | 20 questions in 4 long chats |
| Replies that contradict an earlier scene | 14.1% | 10.4% | +0.6 to +6.8, worse | 20 playthroughs per side |
| Replies that repeat an earlier moment | 6.2% | 1.1% | +2.6 to +7.6, worse | 20 playthroughs per side |
| Replies that decide something for the reader | 3.8% | 1.6% | -0.1 to +4.5, not clear | 20 playthroughs per side |

**How it was done.** Four official stories, three in Korean and one in English, were played fifteen times each per side. The reader is a script: its lines are shuffled by a fixed seed, and both sides hear the same lines and get the same choice at the fork. Code judges the first three rows. Claude Opus 5.6 grades the rest without being told that two sides are compared, after it has found planted faults and left a clean chat alone. For memory, two other works were chatted with for 67 to 90 messages, and then both sides answered the same questions about the same chat. Works, counts, lines and questions were fixed in [comparePlan.mjs](../eval/live/comparePlan.mjs) before the run.

**What a small trial changed first.** The side without the layer finished none of four stories, because nothing told it how far along it was. Given the number of the message, it finished all four. The trial also showed that what a reader says early in a long chat was pushed out of the notes by later promises. That was fixed in the layer before the run, so the memory row describes the layer after the fix.

**Where the layer does worse.** The writer's direction for an episode goes into every reply until the episode ends. When it names a line, such as a prince asking "Why did you not tell me first?", the model may say it two or three times. In two playthroughs a scrap of the model's own talk also got through. Such scraps are now cut, but the table shows the run as it was.

**How to read this.** The ending rows favor the layer by design: its server picks the ending by rule and closes an episode that runs out of replies. A story of normal length fits into the window whole, so memory only matters in very long chats, and four of those are few. In one of the four, some of the first messages still fit. Nobody was asked which side was more fun to read. With memory notes and the long chats included, the layer cost $2.46 per 1,000 replies and the model alone $1.56. The numbers are saved in [compare.json](../eval/live/compare.json), and a check fails when this page says something else.

## Known limits

- A line named in the writer's direction can come back in more than one reply of the same episode.
- Recall matches words, not meaning. A scene that describes something without naming it can miss an older note.
- Notes are written by a model and can be wrong, which is why the reader can correct them.
- Memory belongs to one chat. A character does not carry it to another.
- The leak guard stops long verbatim copies, not paraphrases.
- Replies are checked in full before they are sent, so the first words arrive later than with direct streaming.
