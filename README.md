# SpeakEasy AI

**Say more with fewer taps.** An AI prediction layer for [Cboard](https://github.com/cboard-org/cboard), the open-source symbol board for people who cannot rely on speech.

Pitch deck: [pitch/SpeakEasy-AI-pitch.pdf](pitch/SpeakEasy-AI-pitch.pdf)

## 1. Problem and track

**Track: Accessibility & Inclusive Tech**

People with autism, cerebral palsy or ALS often speak through a symbol board (AAC). Each word can mean opening a folder, finding a picture and going back. "I want to go home" takes about 11 taps on Cboard's default boards. Slow conversation means missed conversation.

Cboard has no next-word prediction. Its one AI feature, "Improve phrase", rewrites a finished phrase for signed-in users. It does not reduce taps.

## 2. Solution and architecture

- **Prediction strip:** four next-word tiles under the output bar, updated after every tap.
- **Photo to board:** photograph a menu or a room and get a ready board.
- **Caregiver voice:** the caregiver speaks, the user gets four quick replies. Speech needs Google Chrome; elsewhere the caregiver can type.
- **Conjunctions:** and, or, but, because and six more, always one tap away under the suggestions.
- **Demo mode:** a live count of taps used against taps without AI.
- **Language picker:** choose the app language on the login page. The prediction strip is English only.

```
 Cboard PWA (React 17, Redux)
 +----------------------------------------------------------+
 | Output bar                                               |
 | PredictionStrip | Mic | Demo counter       Camera button |
 | Board tiles                                              |
 +------+---------------------+--------------------+--------+
        | POST /predict       | /reply_suggestions | /photo2board
        v                     v                    v
 FastAPI ai-service
 +----------------------------------------------------------+
 | n-gram model   -- top 15 -->  LLM reranker  -- top 4 --+ |
 | (seed corpus +                (any OpenAI-compatible   | |
 |  own history)                  API, 1.1 s limit)       | |
 |      |                                                 v |
 |      +------ top 4 if the LLM is slow or down --> MiniLM |
 |                                                   symbol |
 |                                                   matcher|
 +----------------------------------------------------------+
```

A suggestion goes through the same handler as a normal tile. If the service is down, the strip disappears and Cboard works as before.

**What is ours and what is Cboard's.** This repository is a fork, so it carries Cboard's full git history. Cboard is the open-source base and we do not claim it as our work. Everything after commit `1dbf60be` is this project:

```bash
git log --oneline 1dbf60be..HEAD
```

- New: `ai-service/`, `eval/`, `src/components/SpeakEasy/`, `pitch/`, `NOTICE` and sections 1 to 6 of this README.
- Changed in Cboard's own files: 42 added lines in 11 files, for the hooks into the board and for our app name and logo. Cboard's About page, licences and credits are unchanged.

## 3. AI component

**What it does.** An n-gram model (bigram and trigram with backoff) proposes 15 words, weighting the user's own sentences five times higher. An LLM picks the best four using the time, the board and what the caregiver said. A matcher then finds a picture for each word: exact, then lemma, then MiniLM similarity.

**Why combine them.** This is the design reasoning. The LLM half is not measured yet (see below).

| Part     | Strength                                                      | Weakness the other part covers                    |
| -------- | ------------------------------------------------------------- | ------------------------------------------------- |
| N-gram   | Under 1 ms, personal, needs no internet                       | Cannot use context such as a caregiver's question |
| LLM      | Understands context                                           | Network delay, outages, not personal              |
| Combined | Context when the LLM answers in time, n-gram when it does not |                                                   |

**Safe pictures.** Sentence embeddings place opposites close together: "small" matched _large_ and "tired" matched _awake_. A wrong picture is worse than none here, so antonyms are blocked, ambiguous words are hand-checked, and weak matches show text only.

**How we tested it.** `eval/` simulates a user building 30 sentences that are not in the seed corpus. The comparison is the shortest possible path over Cboard's 44 default boards.

<!-- results:start -->

30 held-out sentences, 175 words, no personal history (cold start). LLM: none configured.

| Mode   | Keystroke savings (95% CI) | Top-4 accuracy | Taps with / without AI | Latency p50 / p95 | LLM fallback rate |
| ------ | -------------------------- | -------------- | ---------------------- | ----------------- | ----------------- |
| ngram  | **25.1%** (16.9 to 32.4)   | 57.1%          | 301 / 402              | 0.2 / 9.0 ms      | n/a               |
| llm    | not run (no LLM key)       | –              | –                      | –                 | –                 |
| hybrid | not run (no LLM key)       | –              | –                      | –                 | –                 |

<!-- results:end -->

![Keystroke savings by mode](eval/ablation.png)

Full method, sensitivity table and limits: [eval/results.md](eval/results.md). Run it again with:

```bash
ai-service/.venv/bin/python eval/run_eval.py
```

**Limits.** English only. This is a simulation with no AAC users, and the corpus and test sentences share an author. The savings depend on what a word missing from the boards is assumed to cost.

**Privacy.** Sentence history stays in the browser's local storage, one list per device. The last 50 sentences go to the ai-service with each request and are not stored there. With an LLM configured, candidate words that can come from that history, the current sentence and the caregiver's words go to the LLM provider. Photos are processed in memory, stripped of EXIF data and sent to the vision model. The mic uses the browser's speech service, which in Chrome sends audio to Google.

## 4. Datasets, models, libraries and APIs

| Item                                                                                       | Use                     | Licence                                             |
| ------------------------------------------------------------------------------------------ | ----------------------- | --------------------------------------------------- |
| [Cboard](https://github.com/cboard-org/cboard)                                             | Base app                | GPL-3.0                                             |
| Mulberry symbols                                                                           | Pictures                | CC BY-SA 4.0                                        |
| ARASAAC symbols                                                                            | Pictures                | CC BY-NC-SA 4.0 (non-commercial)                    |
| [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)          | Word to symbol matching | Apache-2.0                                          |
| LLM and vision model                                                                       | Rerank, replies, photos | Provider's terms (configurable, for example Gemini) |
| `seed_corpus.txt` (419 sentences)                                                          | N-gram seed             | Ours, GPL-3.0                                       |
| `test_sentences.json` (30 sentences)                                                       | Evaluation              | Ours, GPL-3.0                                       |
| FastAPI, Uvicorn, HTTPX, NumPy, Pillow, PyTorch, sentence-transformers, Matplotlib, pytest | Backend and evaluation  | See [NOTICE](NOTICE)                                |
| React, Material UI v4, Redux                                                               | Frontend (from Cboard)  | MIT                                                 |
| Claude Code (Anthropic)                                                                    | Coding assistant        | Commercial tool, not part of the app                |
| Web Speech API                                                                             | Caregiver voice         | Browser built-in                                    |

This project is licensed under [GPL-3.0](LICENSE.txt), like Cboard.

## 5. Team

**Thunder Buddies**

- Tapas
- Gagan
- Aditya

## 6. Setup

Needs Git, Node and Python 3.10 or newer. Run the frontend and the backend in two terminals. No API key is needed for the prediction strip.

```bash
git clone https://github.com/KTapas27/hah26-thunderbuddies.git speakeasy-ai && cd speakeasy-ai
```

**Frontend** (Node version in `.nvmrc`), on http://localhost:3000:

```bash
npm install && npm start
```

**Backend** (Python 3.10 or newer), on http://localhost:8000:

```bash
cd ai-service && python3.11 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/uvicorn main:app --port 8000
```

The first start downloads MiniLM (about 90 MB) and later starts take up to 30 seconds. Check http://localhost:8000/health before a demo.

**Environment variables.** Copy `.env.example` to `.env` in the root and in `ai-service/`. Never commit `.env`.

| Variable                                         | Where      | Meaning                                                      |
| ------------------------------------------------ | ---------- | ------------------------------------------------------------ |
| `REACT_APP_AI_URL`                               | root       | ai-service URL. Development default: `http://localhost:8000` |
| `LLM_BASE_URL`                                   | ai-service | OpenAI-compatible endpoint                                   |
| `LLM_API_KEY`                                    | ai-service | Leave empty for n-gram only                                  |
| `LLM_MODEL`, `VISION_MODEL`                      | ai-service | Model names                                                  |
| `LLM_REASONING_EFFORT`                           | ai-service | Optional. `none` turns off slow thinking on some models      |
| `LLM_TIMEOUT`, `REPLY_TIMEOUT`, `VISION_TIMEOUT` | ai-service | Optional, seconds. Defaults 1.1, 3, 20                       |

If `npm run build` runs out of memory, prefix it with `NODE_OPTIONS=--max-old-space-size=8192`.

**Tests**

```bash
CI=true npm test
```

```bash
ai-service/.venv/bin/python -m pytest ai-service eval
```

**Try it:** skip login, tap the stopwatch for Demo mode, then build a sentence from the strip. The camera is in the edit toolbar: tap the lock four times first.

---

# Based on Cboard

_The original Cboard README follows._

[![DPG Badge](https://img.shields.io/badge/Verified-DPG-3333AB?logo=data:image/svg%2bxml;base64,PHN2ZyB3aWR0aD0iMzEiIGhlaWdodD0iMzMiIHZpZXdCb3g9IjAgMCAzMSAzMyIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTE0LjIwMDggMjEuMzY3OEwxMC4xNzM2IDE4LjAxMjRMMTEuNTIxOSAxNi40MDAzTDEzLjk5MjggMTguNDU5TDE5LjYyNjkgMTIuMjExMUwyMS4xOTA5IDEzLjYxNkwxNC4yMDA4IDIxLjM2NzhaTTI0LjYyNDEgOS4zNTEyN0wyNC44MDcxIDMuMDcyOTdMMTguODgxIDUuMTg2NjJMMTUuMzMxNCAtMi4zMzA4MmUtMDVMMTEuNzgyMSA1LjE4NjYyTDUuODU2MDEgMy4wNzI5N0w2LjAzOTA2IDkuMzUxMjdMMCAxMS4xMTc3TDMuODQ1MjEgMTYuMDg5NUwwIDIxLjA2MTJMNi4wMzkwNiAyMi44Mjc3TDUuODU2MDEgMjkuMTA2TDExLjc4MjEgMjYuOTkyM0wxNS4zMzE0IDMyLjE3OUwxOC44ODEgMjYuOTkyM0wyNC44MDcxIDI5LjEwNkwyNC42MjQxIDIyLjgyNzdMMzAuNjYzMSAyMS4wNjEyTDI2LjgxNzYgMTYuMDg5NUwzMC42NjMxIDExLjExNzdMMjQuNjI0MSA5LjM1MTI3WiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+Cg==)](https://digitalpublicgoods.net/r/cboard)
[![Crowdin](https://d322cqt584bo4o.cloudfront.net/cboard/localized.svg)](https://crowdin.com/project/cboard)
[![Backers on Open Collective](https://opencollective.com/cboard/backers/badge.svg)](#backers)
[![Sponsors on Open Collective](https://opencollective.com/cboard/sponsors/badge.svg)](#sponsors)
[![cboard-org](https://circleci.com/gh/cboard-org/cboard.svg?style=shield)](https://app.circleci.com/pipelines/github/cboard-org/cboard)

# Cboard - AAC Communication Board for browsers

[Cboard](https://app.cboard.io) is an augmentative and alternative communication (AAC) web application, allowing users with speech and language impairments (such as autism or cerebral palsy) to communicate with symbols and text-to-speech.

![Cboard GIF demo](public/videos/demo.gif)

The app uses the browser's Speech Synthesis API to generate speech when a symbol is clicked. There are thousands of symbols from the most popular AAC symbol libraries to choose from when creating a board. Cboard is available in more than 40 languages (support varies by platform - Android, iOS, Windows).

**We're using Discord to collaborate, join us at: https://discord.gg/TEH8uxh**

## How does it work?

This video shows Srna. She is one of the children who have received the Cboard Communicator thanks to UNICEF’s ["For every child, a voice"](https://www.unicef.org/innovation/stories/giving-every-child-voice-aac-technology) project.

<a href="https://youtu.be/wqLauXnyLhY"><img src="https://img.youtube.com/vi/wqLauXnyLhY/0.jpg" alt="Watch the Cboard video on YouTube" width="480" height="360"></a>

## Translations

Cboard is available in more than 50 locales (language and region variants), but almost all of them were machine translated and have never been reviewed by a human speaker. There are no official translators on the team: for most languages, the first person to proofread them is a volunteer from the community or a special translator chosen for that language.

**You do not need to be a programmer!** Machine translation gets the words roughly right and the meaning often wrong — a speaker who knows the language and sees the app in context produces something no automatic translation can match. For a child using Cboard to communicate, that difference is the difference between a board that makes sense and one that does not.

Ongoing translation work is tracked in [issue #89](https://github.com/cboard-org/cboard/issues/89) — comment there to claim a language or to ask for one to be added.

### Contributing as a translator

Translation happens on [Crowdin](https://crowdin.com/project/cboard), our localization platform. No installation and no code required.

1. Create a free [Crowdin account](https://crowdin.com/join).
2. Open the [Cboard project](https://crowdin.com/project/cboard) and join it, selecting the language you want to work on. If your language is not listed, ask for it in [issue #89](https://github.com/cboard-org/cboard/issues/89).
3. Say on [issue #89](https://github.com/cboard-org/cboard/issues/89) which language you are taking, so two people don't review the same strings, and ask there for **proofreader** rights on it. Do this before you start: only proofreaders can approve strings, and approved strings are the ones shipped to the app.
4. **Translate** empty strings and **proofread** the existing machine-translated ones. Watch for context: many strings are symbol labels (single words that must read as a child would say them), others are settings and buttons. Crowdin shows the source string.
5. **Approve** each string as you review it, so your pass through the language leaves nothing to redo later.
6. Work in manageable batches — a partially reviewed language is already an improvement, and approved strings reach users on the next release.

A maintainer pulls approved translations into the codebase periodically, so there is nothing else you need to do to publish your work.

### Translations for developers

#### Adding a new language

To add support to a new language, [follow this guide](https://github.com/cboard-org/cboard/wiki/How-to-Add-a-New-Language). The language must also exist in the Crowdin project. If it doesn't, ask a maintainer on [issue #89](https://github.com/cboard-org/cboard/issues/89) to add it.

#### Pulling translations from Crowdin

In order to pull the latest translations from Crowdin into the codebase, you can run `npm run translations:pull`. This will update all language files such as `en.json` as well as the central `cboard.json` file. It needs a Crowdin personal access token in the `CROWDIN_PERSONAL_TOKEN` environment variable: `CROWDIN_PERSONAL_TOKEN={token} npm run translations:pull`. `npm run translations:push`, which uploads `cboard.json` to Crowdin, reads the same variable. After the script completes, changes to the translation files will need to be committed to the repo by the usual process.

## Getting Started

Cboard is developed with the Node.js version pinned in `.nvmrc`. Clone the repo and install dependencies first — see [Setting Up a Local Copy](CONTRIBUTING.md#setting-up-a-local-copy).

### `npm start`

Runs the app in development mode.<br>
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will reload if you make edits.<br>
You will see the build errors and lint warnings in the console.

### `npm test`

Runs the test watcher in an interactive mode.<br>
By default, runs tests related to files changed since the last commit.

[Read more about testing.](https://create-react-app.dev/docs/running-tests/)

### `npm run test:e2e`

Runs the end-to-end tests with Playwright. The tests run against the deployed QA site (`https://app.qa.cboard.io`, set as `baseURL` in `playwright.config.ts`), not your local dev server, so they do not exercise local changes. Run `npm run test:e2e:install` once beforehand to install the browsers.

### `npm run build`

Builds the app for production to the `build` folder.<br>
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.<br>
It also generates a service worker with [sw-precache](https://github.com/GoogleChromeLabs/sw-precache) so that Cboard loads from local cache on future visits.

Cboard is ready to be deployed.

### `npm run build-cordova-debug`

Use this to produce non-minified build for use in debugging within Cordova. It uses `craco` & `craco.config` to customize webpack operation without ejecting react.

See the [ccboard](https://github.com/cboard-org/ccboard) repo for packaging this Cboard application within Cordova.

## Docker getting started

### `make image`

Creates a Docker image with Cboard built for production. The image is tagged as `cboard/cboard:latest`.

### `make run`

Runs the `cboard/cboard:latest` Docker image and serves it at http://localhost:8080.

## Secrets Management

Some external services have APIs we need to access, and these require API keys. To prevent open disclosure of these keys in the public repository, while still tracking them with the code, we encrypt some secrets into a GPG file. These files are `env/local-private.gpg` and `env/prod-private.gpg`.

In order to access the secrets, you must request the `ENCRYPTION_KEY` from @shaycojo and then run the decrypt script: `ENCRYPTION_KEY={key-goes-here} npm run decrypt:local` (or `prod`), which will create the file `.private/local.js` with the secrets in plain text. **The files in `.private` should never be committed to the repository.**

If you need to add or change a secret, make the change to the `.private/local.js` file, and then run the encryption script: `ENCRYPTION_KEY={key-goes-here} npm run encrypt:local` (or `prod`).

_Note: These keys/secrets are *not* required to run or develop Cboard._ They are used with scripts by some team members.

## Thanks

### Symbols sources

<img src="https://mulberrysymbols.org/assets/examples/hello.svg" alt="Mulberry" width="40" height="40"> [Mulberry](https://mulberrysymbols.org/)

<img src="https://static.arasaac.org/images/arasaac-logo.svg" alt="ARASAAC" width="40" height="40"> [ARASAAC](http://www.arasaac.org/)

<img src="https://globalsymbols.com/assets/logo-with-text-5c57659e34824e7b2907a36895745f9e39e7f1c015ea77d6968eb75a52c8389f.svg" alt="Global Symbols" width="40" height="40"> [Global Symbols](https://globalsymbols.com/)

### Translation

<img src="https://support.crowdin.com/assets/logos/crowdin-symbol.png" alt="Crowdin" width="40" height="40">[ Crowdin](https://crowdin.com/) - for providing the localization management platform.

### Testing platform

<img src="https://avatars2.githubusercontent.com/u/1119453?s=200&v=4" alt="Browserstack" width="40" height="40">[ Browserstack](https://www.browserstack.com/) - for providing the automation infrastructure for testing.

### Development

[CSS-Tricks](https://css-tricks.com) - for providing feedback and support from the early stage.

## Contributors

This project exists thanks to all the people who contribute. [[Contribute](CONTRIBUTING.md)].
<a href="https://github.com/cboard-org/cboard/graphs/contributors"><img src="https://opencollective.com/cboard/contributors.svg?width=890&button=false" /></a>

## Backers

Thank you to all our backers! 🙏 [[Become a backer](https://opencollective.com/cboard#backer)]

<a href="https://opencollective.com/cboard#backers" target="_blank"><img src="https://opencollective.com/cboard/backers.svg?width=890"></a>

## Sponsors

Support this project by becoming a sponsor. Your logo will show up here with a link to your website. [[Become a sponsor](https://opencollective.com/cboard#sponsor)]

<a href="https://opencollective.com/cboard/sponsor/0/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/0/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/1/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/1/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/2/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/2/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/3/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/3/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/4/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/4/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/5/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/5/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/6/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/6/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/7/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/7/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/8/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/8/avatar.svg"></a>
<a href="https://opencollective.com/cboard/sponsor/9/website" target="_blank"><img src="https://opencollective.com/cboard/sponsor/9/avatar.svg"></a>

## :memo: Legal & licenses

Copyright © 2017-2024, Assistive Technology LLC & Cboard contributors.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License version 3 as published by the Free Software Foundation.

- Code - [GPLv3](https://github.com/cboard-org/cboard/blob/master/LICENSE.txt)
- Mulberry Symbols - [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- ARASAAC Symbols - [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
