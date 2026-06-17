# Eve Deep Research Agent

A small Eve agent that uses Exa Agent for source-grounded research.

## Overview

- `agent/tools/exa_deep_research.ts` starts and polls Exa Agent runs.
- The tool requires approval before each Exa call.
- Secrets stay in environment variables and are not committed.

## Setup

Requirements: Node.js 24+ and npm.

```bash
npm install
cp .env.example .env.local
```

Add your real Exa key to `.env.local` under the `EXA_API_KEY` name.

Start a local TUI session:

```bash
npm run dev
```

Use `/model` in the TUI if Eve asks you to configure a model provider.

## Environment

Required:

```bash
EXA_API_KEY
```

Model credentials depend on how you run Eve:

- Vercel AI Gateway model IDs can authenticate through a linked Vercel project.
- Direct model providers need their usual provider keys, such as `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`.

Never commit real secrets. This repo tracks `.env.example` only; `.env`, `.env.*`, `.vercel`, `.eve`, and workflow/runtime data are ignored.

## Commands

```bash
npm run typecheck
npm run build
```

## Deployment

Set `EXA_API_KEY` in your deployment environment, not in source. The default Eve channel keeps local development open, allows Vercel OIDC, and otherwise fails closed with placeholder auth until you replace it with your production auth policy.

## License

MIT
