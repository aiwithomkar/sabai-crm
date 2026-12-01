# Sabai WhatsApp CRM

Next.js shared inbox for WhatsApp conversations, AI-assisted replies and human handoff.

Open **Inbox** to inspect a fictional incoming conversation. The same application includes contacts, message templates, campaigns, analytics and a human handoff policy.

## Run locally

Node 22.12+ and npm.

```sh
npm ci
npm run dev
```

The default mock inbox runs in server memory and resets on restart. WhatsApp sending and cloud storage require a developer-owned Meta or InsForge setup. [Server settings](lib/env/server.ts) lists the environment variables. Live model drafting uses a separately configured provider.

## Source layout

The [Next.js App Router](app/) contains the pages and [HTTP routes](app/api/). [components/](components/) implements the operator interface. [lib/](lib/) connects message ingestion, reply drafting, business rules and persistence. [migrations/](migrations/) contains the database schema.

## Verify

```sh
npm test
npm run build
```
