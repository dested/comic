# Story notes: Sal's answer to xkcd 3338

Status: active · 2026-12-17 · board #1239

Sal's own words and asks, kept verbatim-ish so they survive compaction. The comic is built from these plus the
career-book fact sheets in `W:\junk\xkcd\research\` (a.md, b.md, c.md).

## The ask

- xkcd 3338 "Internet Friends" (2026-12-16, 740×12433, ~100 panels, full-width spreads, ends on a cinematic night sky).
- Draw an xkcd-style answer in TypeScript: Sal's story, broken into xkcd format, drawn by code. Post it to Hacker News.
- Plus a generator: anyone types a prompt, Opus 5.5 / Sonnet 5.5 writes the comic, the engine draws it.

## The narrative (Sal, first person)

- Engineer since 2006. Felt like a 10x engineer, ahead of peers from a young age. ASP.NET and C# first, then jQuery,
  Angular. "The beauty of code." Wore Code Poet shirts. Loved the type system, proud of knowing generics, couldn't wait
  to explain them to a new engineer.
- Interviewed hundreds of times, thousands of people. Spoke at conferences around the world, founded companies.
- GitHub back to 2009; he hangs his GitHub contribution dots on the wall of his office, behind his camera.
- Mentored hundreds of engineers. Always knew the perfect tools (WebStorm) and the latest library: grunt → gulp →
  webpack. Trained every new dev to set up their environment exactly like his.
- "My ability to write code is my identity, through and through. It has brought me a lifetime of joy and riches."
- Then it changed. Copilot: never writing a for loop again. Cursor: tab, tab, tab. Then the sidebar changing whole files,
  then multiple files. Still needed context.
- Then "Opus 3.5" (Sal's words; historically Claude 3.5 Sonnet, released 2024-06-20, the day before his
  "lol claude made it so pretty" commit). Big changes, still reviewing, reverting constantly, but faster.
- Claude Code, still reviewing in WebStorm: go to definition, find references, git, prettier after every file change,
  git hooks. "Even though I'm not the one writing the code, my project is still mine. It's still art."
- Frustrating time: models good but not good enough, hallucinations, bugs. Fear that this was the ceiling forever.
  ADHD: could always procrastinate and still succeed, but now quality was a crapshoot; the willpower to not merge was high.
- Opus 4.5: everything changed. Reviewed less, more leash, fewer bugs, better results; he got better too. His job (always)
  is to find the ceiling of these models; the team looks to him for it. With 4.5 the ceiling wasn't hard to find; the job
  was getting as close to it as possible. Built projects he always wanted, revisited dropped ones. Insane amount of fun.
  "I will projects into existence." Often said "damn, that would have been really fun to build." Bounced to other models,
  always came back to Opus.
- Opus 5.5: took a few days to realize. Worried early that this was a model without a ceiling, or one he couldn't find.
  Project after project, maxing out accounts. Went through his archive of every project he ever wanted and picked them off.
  "I'm a person of high taste... this was beyond anything I had seen." A magic box that only he knew about, that produces
  anything if you know how to talk to it, and he knows how. "I've been saying it for 20 years, and I finally have an
  engineer who will listen, who is capable, who is better than me." Instead of scared, egotistical or worried about his
  job: unstoppable. Builds any idea, however erratic or impossible.
- Hasn't opened a code window in about 4 months. Talks to Opus like a friend; doesn't want to work with a robot, so
  doesn't treat it like one, and it treats him the same. Wonders whether he doesn't criticize Opus because it'll mess with
  his code, or because he's losing his mind. Stopped using Git GUIs. Computer littered with personal software: screen
  recorders, widgets. A new to-do list app every month.
- slop.dested.com: every side project since 2026-07-01 with tokens, dollars, commits; its tokens-per-day chart had to be
  log scale because otherwise it made no sense.
- New tab, `mkdir thing`, `git init`, `claude`: the last command he typed in that folder.
- More apps in the App Store than in his entire career. More successful game developer than ever.
- Builds apps for and with his kids every week. They last 4 days before boredom, but one prompt for 4 days of a two-player
  pony game with his daughter that shouts her name when she gets carrots is more than worth it. (Never name her.)
- Bought Opus a Mac mini so it can do builds, "just like I would an engineer". Ran out of disk, bought 20 TB so he'd never
  buy again. An insane amount of tooling on his computer that only Claude uses. It manages the Mac mini completely.
- "There's nothing Opus can't build with the right harness. If you don't have that harness, build it or stop
  complaining." "Opus 5.5 is a model without a ceiling, and that should concern everyone."
- "I don't worry about bugs anymore. If the output isn't what I thought it should be, it's because I didn't prompt it
  correctly, and that's a skill issue."
- "So long as Claude can see the results, it will get it right." (bx, the game tooling: give it eyes.)
- The K-shaped industry: engineers fighting it go down the K, engineers embracing it go up. "At least I hope that's what's
  happening, because that's my plan." No other option but to capitulate to the new reality.
- What would Da Vinci or Rembrandt do with these tools? Scoff, or make it do something no one else can?
- "Those of us who wrote code in the before time will be heralded as heroes. We were the ones who trained the great beast.
  We were the last foot soldiers." Two-week sprints, story points and year-long dev cycles will be so foreign no one will
  believe it happened.
- "I don't know what next year looks like. But it has to be incredible... Good or bad, we will be in awe of our reality.
  It is our job as engineers to help the rest of the world navigate their new power. For now, anyway."
- "I don't really know how to end this. It's hard to tell a story when you're still in the middle of it. Happy New Year,
  everyone."

## Facts already confirmed from the career book

- 2024-06-21 (a Friday): building a JavaScript notebook. 2:43pm "initial kernel flow", 3:38pm "way more scaffolding":
  as far as the code shows, the last thing he typed completely by hand. 8:45pm "cleanup, added ui, pretty insane",
  9:07pm "lol claude made it so pretty". (`W:\code\career-book\samples\june-21.md`)
- Book standing answers: name no family, friends or colleagues; wedding site never; work repos story-only.

## Added 2026-12-17 (later)

- His starting repo (`github.com/dested/sal-starter`): every project begins from it. He still keeps control by picking the
  stack by hand (TypeScript, React, Tailwind, tRPC, Bun, Postgres + Prisma), "but even that is wavering".
- "We used to say if I can't review the code, I can't submit it. Now I'm committing in languages I've never even heard of
  before, because Opus said it was ideal."
