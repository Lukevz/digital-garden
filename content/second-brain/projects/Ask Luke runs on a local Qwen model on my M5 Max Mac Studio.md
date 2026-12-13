---
title: Ask Luke runs on a local Qwen model on my M5 Max Mac Studio
created: 2026-12-08
updated: 2026-12-13
tags: [ai, projects, websites, pkm]
type: project
status: settled
---

Ask Luke is self-hosted on my M5 Max Mac Studio at home, running the exact model `qwen4:35b-a3b-nvfp4` via Ollama's MLX runner (an open-weight Qwen4 Mixture-of-Experts model with ~3B active parameters per token quantized to 4-bit NVFP4) and connected to Vercel through an encrypted Cloudflare Tunnel. Because inference runs on my own silicon rather than an external API, visitor questions stay off third-party frontier model providers while still streaming fast in real time.

## How the whole setup works end to end

When you type into the CLI on `lukevz.com`, the browser calls Vercel's `/api/chat` serverless endpoint over Server-Sent Events (SSE). Before touching the Mac Studio, `/api/chat` verifies the session via Cloudflare Turnstile (bot protection) and checks Vercel KV (`@vercel/kv` / Upstash Redis) for per-visitor rate limits and single-host concurrency slot leasing so parallel visitors don't pile up on local GPU memory. From Vercel, requests cross over a Cloudflare Tunnel gated by Cloudflare Access service tokens into Ollama (`http://localhost:11434`) on the Mac Studio — no router ports are opened at home. In local development, my laptop can hit the Studio directly over Tailscale instead of the tunnel.

## Retrieval, voice, and offline fallback

Rather than running a hosted vector database, every markdown note in my second brain, case studies, writing, book shelf, and site config is compiled at build time (`npm run index`) into a single committed JSON file (`src/data/brain-index.json`) using hybrid BM25 term stats and `gemini-embedding-001` vectors. At chat time, Qwen runs an agentic tool loop (`search_notes` and `count_notes`) fused in-memory with Reciprocal Rank Fusion, alongside compact identity context (`bio.md`), out-of-scope guardrails (`out-of-scope.md`), and real first-person Q&A pairs (`conversations.md`) to match my voice. If the Mac Studio is asleep, rebooting, or under load, `/api/chat` degrades cleanly to an offline capture mode or fallback rather than failing silently. Read more about the site in [[lukevz.com is hand-built with vanilla HTML CSS and JS]] and [[Site MOC]]. Hub: [[PKM MOC]].
