---
title: Axon Labs moved our team from Figma prototypes to Next.js in hours
created: 2026-10-01
updated: 2026-12-08
tags: [designsystems, axon, ai, prototyping, instinct]
type: project
status: settled
---

In 2026 I drove adoption of Axon, Instinct Science's design system, from 0% to 57% across a 1M-plus line codebase, and built Axon Labs so our design team could prototype directly in code instead of brittle Figma flows.

Axon Labs is a Next.js prototyping environment on Vercel that mirrors the production design system with our Figma tokens rebuilt into a Material UI theme. All four designers on my team use it daily with Cursor and Claude Code, building 50 to 100 prototypes in its first year and cutting iteration cycles from weeks down to hours. We start in FigJam to agree on the flow, then prove it in code. I wrote the full case study at /#work/axon-labs.

To drive real adoption across four coexisting UI libraries (Axon, brand, MUI, and custom), I built an adoption tracking dashboard and still ship 5 to 10 migration PRs a week myself. I also moved our docs to Docusaurus with Notion sync and built Ask Axon, an AI chat over the design system docs paired with Claude skills that point engineers and coding agents to the right Axon components. Related: [[Design Systems MOC]], [[I lead a team of four designers at Instinct]], and [[Design tokens are the unlock]].
