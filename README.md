# Eve Deep Research Agent

An Eve agent template that uses Exa Agent as a human-approved deep research tool. It is intentionally small: an Eve channel, a standing prompt, and one source-grounded research tool.

## Features

- Eve filesystem-first agent structure.
- `exa_deep_research` tool for Exa Agent deep research, list building, enrichment, structured outputs, and citations.
- Human approval before every Exa run to guard usage-based costs.
- Runtime-only secrets via environment variables.

## Quick Start

Requirements: Node.js 24+ and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Add your real Exa key to `.env.local` under the `EXA_API_KEY` name.

Then ask the agent a research question. The Exa tool will request approval before it spends credits.

## Environment

Required:

```bash
EXA_API_KEY
```

Model credentials depend on how you run Eve:

- Vercel AI Gateway model IDs can authenticate through a linked Vercel project.
- Direct model providers need their usual provider keys, such as `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`.

Never commit real secrets. This template tracks `.env.example` only; `.env`, `.env.*`, `.vercel`, `.eve`, and workflow/runtime data are ignored.

## Development

```bash
npm run typecheck
npm run build
```

## Publishing As A GitHub Template

1. Create a public GitHub repository from this local repo.
2. Push only tracked source files, not local env files.
3. In GitHub repository settings, enable **Template repository**.

Before publishing, run:

```bash
git status --short
git ls-files
rg -n "(sk-[A-Za-z0-9_-]+|gh[pousr]_[A-Za-z0-9_]+|BEGIN .*PRIVATE KEY)" --glob "!.env*" --glob "!node_modules/**"
```

The scan should show placeholders only, never real keys.

## Deployment Notes

Set `EXA_API_KEY` in your deployment environment, not in source. The default Eve channel keeps local development open, allows Vercel OIDC, and otherwise fails closed with placeholder auth until you replace it with your production auth policy.

## License

MIT
