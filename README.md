# Sabai WhatsApp CRM

Next.js shared inbox for WhatsApp conversations, AI-assisted replies and human handoff.

![Agent inbox showing an unsent draft with its approved booking FAQ source](docs/inbox.png)

## Review a suggested reply

Open **Inbox**, select the sample inquiry and choose **Suggest a reply**. Review the FAQ source, then choose **Use in reply** to move the suggestion into the composer. The operator decides whether to send it.

## Run locally

Node 22.12+ and npm.

```sh
npm ci
npm run dev
```

The default mock inbox runs in server memory and resets on restart. WhatsApp sending and cloud storage require a developer-owned Meta or InsForge setup. [Server settings](lib/env/server.ts) lists the environment variables. Live model drafting uses a separately configured provider.

## How the FAQ draft is grounded

```mermaid
flowchart LR
    Q[Incoming message] --> V[Orama vector search]
    V -->|clear match| A[Approved FAQ article]
    V -->|weak match| R[Rewrite once]
    R --> V
    V -->|still ambiguous| H[Human review]
    A --> D[Draft with source]
    D --> H
```

The [FAQ graph](lib/ai/faq.ts) uses LangChain and LangGraph to search four fictional articles using local vocabulary-based vectors. It records the source ID and attempt count. When enabled, the model receives the selected article. FAQ suggestions require operator review. The feature runs in mock mode by default. Set `FAQ_DRAFT_MODE=on` to opt into it with another data backend.

## Source layout

The [Next.js App Router](app/) contains the pages and [HTTP routes](app/api/). [components/](components/) implements the operator interface. [lib/](lib/) connects message ingestion, reply drafting, business rules and persistence. [migrations/](migrations/) contains the database schema.

## Verify

```sh
npm test
npm run build
```

### Browser regression

After the production build, run `npx playwright install chromium` and `npm run test:e2e`. Playwright launches a loopback server and exercises the workflow described above in a fresh browser profile.
