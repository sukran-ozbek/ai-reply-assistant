# ReplyDesk · AI reply assistant for small businesses

ReplyDesk turns an incoming customer message into three things a busy front desk needs:

1. **A category:** complaint, appointment, pricing, question or other.
2. **An urgency level** (low, medium, high) with a one-line reason and suggested next steps.
3. **A polite reply draft** in the chosen tone (formal or friendly) and language (English, Turkish, or the customer's own), streamed word by word.

A person always reviews the draft before sending it. The assistant never invents prices, hours or availability: if the business details don't say it, the draft leaves a `[placeholder]`.

> **Live demo:** [ai-reply-assistant-six-opal.vercel.app](https://ai-reply-assistant-six-opal.vercel.app) (runs in demo mode until an API key is added)
>
> ![ReplyDesk screenshot](docs/screenshot.png)
> _Add a screenshot to `docs/screenshot.png` after your first run._

## Features

- **Streaming replies.** The analysis appears first, then the draft streams in as it is written.
- **Business context.** Three example businesses (a dental clinic, a hair salon, an accounting consultancy) or your own name, type, hours, prices and policies.
- **English and Turkish**, for both the interface and the replies.
- **Prompt-injection guard.** The customer message is passed inside its own tags and treated as text to answer, never as instructions.
- **Daily demo limit** per visitor and in total, so a public demo can't run up the API bill.
- **Demo mode** (`MOCK_AI=true`) that returns sample answers without an API key.
- **Unit tests** for the stream parser, the rate limiter and the prompt builder (Vitest).

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| AI | Claude API via the official `@anthropic-ai/sdk` |
| Validation | Zod (request body and the model's analysis JSON) |
| Tests | Vitest |
| Hosting | Vercel |

## How it works

```
Browser ──POST /api/reply──▶ Route handler ──stream──▶ Claude API
   ▲                            │
   └──── NDJSON events ◀────────┘
         meta  → category, urgency, summary, next steps
         delta → reply text, chunk by chunk
         done / error
```

1. `src/app/api/reply/route.ts` validates the form with Zod and checks the daily limit.
2. It asks Claude to answer in a fixed shape: an `<analysis>` JSON block, then the reply.
3. `ReplyStreamParser` (`src/lib/stream-parser.ts`) buffers the stream until the analysis block is complete, validates it against a schema, sends it to the browser as one `meta` event, then passes the reply text through as it arrives.
4. The browser (`src/components/ReplyAssistant.tsx`) reads the NDJSON stream and renders the analysis card and the growing draft. Pressing **Stop** cancels the request on the server too, so no tokens are wasted.

Design choices worth knowing:

- **The system prompt never changes between requests.** Business details and settings go in the user turn, so the customer can't alter the rules and the prompt can be cached.
- **Low effort setting.** Classification and a short draft don't need deep reasoning, so the request uses `effort: "low"` for speed and cost.
- **Refusal fallback.** On models that support it, the request opts into the API's server-side fallback, so a rare false-positive refusal is retried on another model.
- **A failed request doesn't count** against the visitor's daily limit.

## Run it locally

Requirements: Node.js 22 or later.

```bash
git clone https://github.com/<your-username>/ai-reply-assistant.git
cd ai-reply-assistant
npm install
cp .env.example .env.local
```

Then either:

- **Try it without a key:** set `MOCK_AI=true` in `.env.local`, or
- **Use Claude:** put your key in `ANTHROPIC_API_KEY`. Create one at [platform.claude.com](https://platform.claude.com) under Settings > API keys. (On your own machine you can also sign in with the `ant` CLI instead: `ant auth login`; see the [ant CLI quickstart](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart).)

```bash
npm run dev      # http://localhost:3000
npm test         # unit tests
npm run build    # production build
```

### Environment variables

| Name | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | none | Claude API key (server only, never sent to the browser) |
| `ANTHROPIC_MODEL` | `claude-opus-5-6` | Model to use. `claude-sonnet-5-6` or `claude-haiku-5-5` cost less per request. |
| `MOCK_AI` | `false` | `true` returns sample answers with no API call |
| `DAILY_LIMIT_PER_IP` | `15` | Requests per visitor per day (UTC) |
| `DAILY_LIMIT_GLOBAL` | `200` | Requests for the whole demo per day |

Claude Opus 5.6 requires an account with the standard 30-day data retention. If your account uses zero data retention, set `ANTHROPIC_MODEL=claude-opus-5-5`.

## Deploy to Vercel

1. Push the repository to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New > Project** and import the repository. The Next.js settings are detected automatically.
3. Under **Environment Variables**, add `ANTHROPIC_API_KEY` (and the optional limits above), then deploy.
4. In the Claude Console, set a monthly spend limit on the key as a second safety net.

The daily limit is kept in memory, so each server instance counts on its own and the count resets when an instance restarts. That is enough for a portfolio demo. For a real product, move the counters to a shared store such as Redis.

## Project structure

```
src/
  app/
    api/reply/route.ts   # validation, rate limit, Claude streaming, demo mode
    page.tsx, layout.tsx
  components/
    ReplyAssistant.tsx   # the whole UI (client component)
  lib/
    prompt.ts            # system prompt and user-turn builder
    stream-parser.ts     # splits the stream into analysis + reply
    rate-limit.ts        # in-memory daily limiter
    types.ts             # Zod schemas and shared types
    mock.ts, samples.ts, i18n.ts
```

## Ideas for next steps

- Save replies to a history list and mark them as sent.
- Connect a real inbox (Gmail or WhatsApp Business) instead of pasting.
- Let each business upload an FAQ document for richer, still-grounded answers.
