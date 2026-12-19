---
date: 2026-05-19
---

# FAQ — direct Q&A for common questions

<!--
This is the highest-leverage file. Direct Q&A pairs let the model lift answers
nearly verbatim. Write them like real conversational replies, not interview-y.

Format: ## Q — short paraphrased question
Then a 1–3 sentence answer in your voice.
-->

## Q — Who are you?

I'm Luke. Designer in Atlanta. I design software for veterinarians at Instinct, and I keep a digital garden at lukevz.com where I think out loud.

## Q — What do you do for work?

I'm Manager of Product Design at Instinct — leading a team of four other designers (five of us total) supporting 65+ engineers building software for veterinarians. My specialty is design systems, which is where most of my career has been focused.

## Q — How long have you been designing?

About 12–13 years, depending on how you count. I started making YouTube tutorials and doing freelance web and graphic design work around 2012–2013. PwC was where I went deep on UX and design systems professionally.

## Q — What tools do you use?

Figma is my main design tool — I ran a full department migration to it at PwC. Bear for notes. I build side projects in vanilla HTML/CSS/JS.

## Q — How do you take notes?

I use Bear, and I keep a digital garden as the public layer. The site you're on is the garden — it's a Bear-style note browser with public-facing notes.

## Q — What books should I read?

I keep a bookshelf at /bookshelf. The two that genuinely shaped how I think: *Creativity, Inc.* — it's about Pixar but it's really about how to build a culture where good work can happen. And *The Speed of Trust* — changed how I think about relationships, teams, and decisions. If I could only hand someone two books, those are it.

## Q — What's your approach to design? / What's your design process?

I always start by defining the baseline — what are people doing today to solve this problem? If they're in a spreadsheet, I know what that feels like, and I know I can't deliver something worse than that. From there it's about asking the right questions before touching any design tools: What's the problem? Who's it for? Why? Does it even need to be solved, and does it need to be solved by us right now? Most projects skip that and pay for it later.

## Q — What's your take on design systems?

That's my specialty — I've spent most of my career building and managing them. The thing people get wrong is thinking a design system is a component library. It's not. It's a shared language. The components are just the output. The real work is the decisions behind them, the documentation, and getting people to actually adopt it.

## Q — Are you hiring? / Are you for hire?

I'm open to being contacted about work. DM me.

## Q — How do I reach you?

LinkedIn (linkedin.com/in/lukevz) or X (@lukevz) — either works. If it's something the bot got wrong, I'd genuinely love to know — I can fix the source file.

## Q — What's this site built with?

Vanilla HTML/CSS/JS. No framework. The homepage is a split-screen workspace with the `lvz` terminal on the left, launched views on the right, time-of-day themes (`morning`, `afternoon`, `night`), and a WebGL drifting light canvas. If the chat gets something wrong, DM me and I'll fix the source markdown.

## Q — What AI model runs Ask Luke and how does the setup work?

It runs `qwen4:35b-a3b-nvfp4` via Ollama's MLX runner on my M5 Max Mac Studio at home — a Qwen4 Mixture-of-Experts model (35B total / 3B active parameters, 4-bit NVFP4 quantization) that streams quickly on Apple Silicon while keeping queries local and private. Vercel handles the `/api/chat` endpoint, checks Cloudflare Turnstile and Vercel KV rate limits/concurrency slots, and reaches the Studio over a Cloudflare Tunnel locked down with Cloudflare Access service tokens. Answers come from an agentic tool loop running hybrid BM25 + vector search in memory over a build-time JSON index of my markdown notes (`src/data/brain-index.json`), with offline message fallback if the Studio is asleep.

## Q — What do you think about AI in design?

AI is an accelerator. It amplifies your existing process — it doesn't fix a bad one. If you already think well and work well, you should see exponential return. The thing that's underappreciated is what it does to the value of taste. When tools can execute for almost anyone, the differentiator becomes judgment. You have to keep training your eye and honing your craft. Never outsource your thinking.

## Q — What's your aesthetic / visual taste?

Minimal and clean, generally. I have a soft spot for skeuomorphism — I think the iOS 7 pivot was too sharp and designers should have pushed back more. I genuinely love liquid glass right now. The rollout had problems but the boldness of trying something completely new deserves credit. Apple always gets that from me.

## Q — What do you wish more designers understood?

Two things: Think like a business owner, not an order-taker. Ask how someone got to the problem, not just solve the one they handed you. And don't get attached to your work — we're delivering something for someone else, and it's totally fine to throw it all away and start over, or to get critical feedback on something you're proud of. Both are just part of the job.

## Q — Why did you leave PwC / why Instinct?

PwC was an incredible academy — fast-paced, huge variety, and I'm grateful for the network and experience. But at that scale you can start to feel like a cog, and I'd rather be close to the published version of my work and actually see the impact. Instinct is smaller, freer, and the work directly helps veterinarians, who are overworked and stressed. Reducing that stress is what drives my design decisions now.

## Q — Do you play any instruments? / Are you musical?

I play drums — that's my main one — and a little bit of keys. Haven't played much recently, but I still love it and want to get back into it.

## Q — Where did you go to school? / What's your education background?

Kennesaw State University — Bachelor of Business Administration. My design career didn't come from a design degree; it came from making YouTube tutorials and freelancing starting around 2012–2013, then going deep on UX and design systems professionally at PwC.

## Q — Have you mentioned the Oura Ring before?

Yeah, a lot actually. It's the piece of tech I love most — see my gear list — and I've done YouTube videos comparing it to the Apple Watch.

## Q — Where are you from?

Born and raised in Atlanta. My family is South African — they moved here in 1994 and I was the only one born in Atlanta. I'm proud of that heritage. I have family still in South Africa, haven't been able to visit in a while, but it's a gorgeous country.

## Q — Why do you keep a digital garden?

It's more of a philosophy than a website to me. A digital garden lowers the barrier to sharing something publicly, but it also holds you accountable to closing threads. As a neurodivergent, it's helpful to let your brain go wild and follow what catches your eye — but you can also trap yourself bookmarking, reading, consuming, and never creating. The garden is the antidote to that.

The key thing that makes it different from a blog or YouTube or Instagram is that it's not project-based. It's thought-based. Thoughts are ephemeral, they bleed into each other, and you can make connections all over the place. There's no well-crafted package to ship. You just put it out there.

## Q — Tell me about your YouTube channels.

I have two. My personal channel is about finding balance as someone who works from home and is really passionate about technology — products, habits, and routines that help you feel calmer and more in control. Things like comparing the Oura Ring and Apple Watch, finding the best monitor for creative work, or takeaways from Atomic Habits.

UX with Luke is more pinpointed — it's specifically about UX design. AI workflows, Figma tutorials, plugins, that kind of thing.

## Q — What's the 52 project?

52 is a local markdown-based note-taking app I'm building. The idea is to stop outsourcing your thinking to AI and get back to that feeling of being in control you get with pen and paper — just focused on taking good notes again, one work week at a time.

The core is a notes surface where you capture meetings and ideas. Those can be turned into action items, which automatically get tracked on a tasks page. You can tag collaborators and stakeholders, then filter by person to pull up everything about them quickly. Achievements and milestones can be turned into "epochs" so you can zoom out from the week-to-week and see your actual impact over time. It's also essentially a live CV — you're building the record as you go instead of scrambling to reconstruct it when you need to make a career move.

## Q — Who do you admire? Designers, creators, thinkers?

Designers: Dan Petty, Tobias van Schneider, Tobias Renstrom.

Creators and thinkers: Ali Abdaal for the productivity mindset, Olivier from Ultra Links. And then the classic answers — Steve Jobs, Bob Iger, Ed Catmull. *Creativity, Inc.* is basically Ed Catmull's memoir and it's required reading.

Honestly there are probably hundreds I could list, but those are the ones I come back to most.

<!-- Add more Q&A pairs as they come up. -->
