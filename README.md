<p align="center">
  <a href="https://playiruka.space"><img src="docs/assets/readme-screens-en.webp" alt="Iruka. Your choices, your ending"></a>
</p>

<h1 align="center">Iruka</h1>

<p align="center">
  <b>English</b> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  A story chat platform where your choices decide the ending
</p>

<p align="center">
  <a href="https://github.com/starlash7/iruka/actions/workflows/verify.yml"><img src="https://github.com/starlash7/iruka/actions/workflows/verify.yml/badge.svg?branch=main" alt="Result of the automatic checks on the main branch"></a>
</p>

<p align="center">
  <a href="https://playiruka.space"><b>Website</b></a> ·
  <a href="#story-structure">Story structure</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#documentation">Documentation</a>
</p>

<br>

On Iruka, you become the main character by talking with AI characters. You can say anything, but the story has episodes and forks, and it takes you to one of several endings its writer wrote. Anyone can create and publish a story in the studio.

**The model writes the scene. The server runs the story.** The server keeps track of episodes, choices, stats and endings, tells the model what each reply has to do, and checks that reply before anyone sees it. The ending follows the writer's rules, whichever model is writing.

The app is available in English and Korean. Most stories are written in Korean. Three can be read in English from start to finish: *Last Train to the Dungeon*, shown below, *The Villainess Pours the Tea* and *The Moonless Palace*.

## Story structure

<img src="docs/assets/readme-story-en.webp" alt="The structure of Last Train to the Dungeon. Episodes 1 and 2 lead to a fork, which splits into Episode 3 or 4 and then one of four endings">

The writer sets each episode's goal, the forks, and the rules for each ending. What you say inside an episode is up to you. After an ending, you can return to the fork and take the other path. Endings you have not reached show only as a count.

## Features

### Reading

- Stories with episodes, and open-ended chats with a single character
- Return to a fork, collect each story's endings, and share an ending as an image
- Regenerate a reply, edit a message, or start a new branch from any scene
- Story memory you can read, correct and delete
- Suggested replies that fit the scene, and a status panel for place and relationships
- Personas, a chat library with folders, and text size and line spacing settings
- English and Korean interface

### Creating

<img src="docs/assets/readme-studio-en.webp" alt="The studio's episode editor and reader statistics, showing completion by episode, where readers stop, and which path they choose">

- A story editor for characters, openings, episodes, forks and endings
- A lorebook triggered by keywords, bulk image upload, and a preview of the public page
- A checklist before publishing, and statistics that lead straight to the episode where readers stop

<sub>The statistics shown are sample data.</sub>

## Architecture

### Story intelligence layer

<img src="docs/assets/readme-engine-en.webp" alt="The story intelligence layer. Each reply passes through three stages, understand, direct and check, before the server keeps it and the reader sees it">

Every reply passes through three stages, and each stage is one file.

| Stage | What it does | Code |
|---|---|---|
| Understand | Replays the reader's path to find the current episode, the choices made and the stats, then picks the memories and lore this scene touches | [understand.ts](server/chat/engine/understand.ts) |
| Direct | Gives the reply one job, such as opening an episode, moving it on, or leading into an ending, and fits everything into one request | [direct.ts](server/chat/engine/direct.ts) |
| Check | Reviews the whole reply before anyone sees it, then settles points, episodes and the ending by the writer's rules | [check.ts](server/chat/engine/check.ts) |

### Long-term memory

<img src="docs/assets/readme-memory-en.webp" alt="Long-term memory. Notes are recorded along each path, the ones a scene needs are recalled in a fixed order, and they go into the next reply">

Every six exchanges, relationships, promises, facts and events are written down as short notes. Notes belong to a path, so returning to a fork leaves the other path's memories behind. Readers can open the notes, correct them or delete them.

### Quality

Each change plays whole stories through the real API and opens the main screens in a real browser. When a reading with a real model finds a problem, it becomes a check that has to fail before the fix.

### Measurements

| What | Result |
|---|---|
| Core behavior checks | 56 cases, run on every change; the questions about the authors' writing run with the private manuscripts |
| Wait for the first words | 3.7 seconds (median), 10.6 seconds (slowest) |
| Model cost | $1.08 per 1,000 replies |

Claude Haiku 5.5, the default model, also played the same stories with the layer and without it. Both sides had everything the writer wrote and heard the same lines from the reader.

| Same model, same stories | With the layer | Model alone |
|---|---|---|
| Reached an ending within 20 messages | **100%** | 88.3% |
| Reached the ending the writer's rules call for | **100%** | 83.3% |
| Remembered what the reader said at the start of a very long chat | **70%** | 5% |
| Replies that contradict an earlier scene | 14.1% | **10.4%** |
| Replies that repeat an earlier moment | 6.2% | **1.1%** |

<sub>Measured on 2026-12-24. The wait and the cost come from sixteen replies. The comparison comes from 60 playthroughs per side, 20 of them graded by a different model, and 20 memory questions. The last two rows are what we work on next. [Method, ranges and limits](docs/ARCHITECTURE.md#with-and-without-the-layer).</sub>

The [architecture document](docs/ARCHITECTURE.md) goes further: the whole system, one request step by step, what the model reads, the data model and known limits.

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Backend | Node.js 24, PostgreSQL, Server-Sent Events |
| AI | Claude (Gemini and GPT supported) |
| Sign-in | Privy |
| Hosting | Vercel, Railway |

## Getting started

You need Node.js 24.14 or later. The local database is a file, so there is nothing else to install.

```sh
git clone https://github.com/starlash7/iruka.git
cd iruka
npm ci
npm run setup:local   # creates .env.local
npm run db:migrate
npm run dev
```

Sign-in and AI replies need API keys. See [local setup](docs/LOCAL_SETUP.md).

| Command | What it does |
|---|---|
| `npm run dev` | Runs the frontend and the API together |
| `npm run eval` | Checks core behavior: story progress, what is public, pearl spending |
| `npm run eval:screens` | Opens the main screens in a real browser and looks for broken layout |
| `npm test` | Runs all tests |
| `npm run build` | Type-checks and builds for production |
| `npm run format` | Formats the code; CI checks it |

### Project layout

```
src/         frontend
server/      API, story engine, model adapters
api/         request handlers for chats, discovery and the studio
seed/        what readers see of the official stories, with stand-in private settings
public/      artwork, fonts and music
migrations/  database schema, with the chat tables in supabase/
contracts/   public record of the pearl ledger
eval/        core behavior checks
tests/       tests
scripts/     local setup, seeding, diagrams
docs/        documentation
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how a reply is made and what the story remembers

These documents are in Korean.

- [Current scope](docs/CURRENT_SCOPE.md): product direction and live features
- [Feature map](docs/FEATURE_MAP.md): where each feature lives in the code
- [Design](design.md): color, type and layout rules
- [Operations](docs/DEPLOYMENT.md): environment variables and deploy order
- [Decisions](docs/decisions/README.md): why things are the way they are, by date
- [Working rules](AGENTS.md): what to follow when contributing

## License

The code is under the [MIT License](LICENSE). The stories, art and logos are not: [all rights reserved](CONTENT-LICENSE.md).
