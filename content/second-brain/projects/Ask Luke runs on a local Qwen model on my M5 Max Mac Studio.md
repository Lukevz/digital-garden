---
title: Ask Luke runs on a local Qwen model on my M5 Max Mac Studio
created: 2026-12-08
updated: 2026-12-08
tags: [ai, projects, websites, pkm]
type: project
status: settled
---

Ask Luke is self-hosted on my M5 Max Mac Studio at home, running `qwen4:35b-a3b-nvfp4` via Ollama and connected to Vercel through a Cloudflare Tunnel.

## Tunnel, guardrails, and search

Vercel's `/api/chat` endpoint talks to the Mac Studio over a Cloudflare Tunnel gated by Cloudflare Access service tokens, with Cloudflare Turnstile for bot protection and Vercel KV for rate limits and concurrency slot leasing. If the Mac Studio is offline, the chat switches to a fallback that saves visitor messages or points to X. Answers stay grounded in my markdown second brain and live site content, compiled into a static hybrid BM25 and vector search index that rebuilds via GitHub Actions whenever I push updates. Read more about the site in [[lukevz.com is hand-built with vanilla HTML CSS and JS]] and [[Site MOC]]. Hub: [[PKM MOC]].
