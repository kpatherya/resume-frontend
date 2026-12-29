---
layout: post
title: "MapEvolve: Paying for the Right Model, One Question at a Time"
date: 2026-12-22 12:00:00 -0500
description: why a router should pick a vision-language model for each question
excerpt: The most capable vision-language model is too expensive to call on every question, and the cheapest one fails on the hard ones. MapEvolve reads each question first and picks a model that fits it. On 192 questions about Georgia Tech landmarks, it kept 90% of GPT-5.1's accuracy for about 3% of its model cost.
---
<div class="post-note" markdown="1">
Special thanks to Selim Tekin and Ling Liu, instructors of CS6220, to TypeSafe for access to Jev, and to the Georgia Tech archive for photos. To see MapEvolve at work, try the [step-through demo](/demos/mapevolve/index.html), which replays saved runs without calling any models.
</div>

Picture a campus app for Georgia Tech. One visitor points their phone at a building and asks, *"Which building is this?"* Another holds up an archive photo next to today's view and asks what changed. A third wants to know whether a caption saying the Kendeda Building "opened in 2021" is right.

Behind the app sits a vision-language model (VLM), a model that reads images as well as text. There are dozens to choose from, and they are not priced alike. In our pool of 14 models, GPT-5.1 was the most accurate. It also cost more than 60 times as much per question as the cheapest model, Gemma 3 4B.

So which one should the app call?

### Why not always call the best model?

Because the bill grows with every question. At November 2026 list prices, a million questions a month would cost about <span>&#36;</span>3,800 in GPT-5.1 calls, against about <span>&#36;</span>60 for Gemma 3 4B. For a campus app, or any product that answers questions about photos, that gap is the difference between a feature and a budget line someone has to defend.

And most of that money buys nothing. We sorted our test questions into easy, moderate and hard. On the easy ones, the cheapest model and GPT-5.1 each got about 40 of 49 right. Calling the expensive model there is paying for an answer you would have gotten anyway.

### Why not always call the cheapest?

Because hard questions are where it falls apart. On hard questions, Gemma 3 4B got 27 of 83 right, while GPT-5.1 got 55.

The failures are easy to picture. Shown photos of George/Scheller Tower and the Scheller College of Business, both Gemma 3 models treated the word "Scheller" as proof that the photos showed the same building. Across 20 pairs of photos of *different* buildings, the cheapest model got 13 wrong. GPT-5.1 got 2 wrong.

<div style="text-align: center;">
    <img src="/assets/mapevolve/accuracy-by-difficulty.svg" width="85%" alt="Grouped bar chart of accuracy by labelled difficulty. Easy, n = 49: Economy 40, Balanced 39, Intelligence 40 correct. Moderate, n = 60: Economy 30, Balanced 39, Intelligence 45. Hard, n = 83: Economy 27, Balanced 48, Intelligence 55." />
    <em><br>Fig. 1. <b>The gap only opens on hard questions.</b> On easy questions, the cheapest model (Economy) does as well as GPT-5.1 (Intelligence). On hard ones it falls far behind, and MapEvolve (Balanced) recovers most of the gap.</em>
</div>

There is one more reason to mix models. On a separate set of 53 questions, we checked which model would have been best for each one in hindsight. That perfect mix scored higher than always calling GPT-5.1 (3.87 against 3.58 out of 4), at 36% of its cost.<sup>1</sup> No single model is the best choice for every question, not even the most expensive one.

That is the job of a router: look at each question, work out what it needs, and pay for no more than that.

### How MapEvolve decides

MapEvolve handles each question in four steps.

1. **Look at the photos cheaply.** Simple image checks run on a laptop in a fraction of a second. Do two photos share matching details? When was each one taken?
2. **Describe the question.** A small, fast judge model, TypeSafe's Jev, says what kind of question it is, how hard it looks, and whether the photos can answer it at all. Jev never picks the model. It only describes.
3. **Decide whether to answer.** If the photos can't answer the question, MapEvolve says so before paying for a model call. Out of 18 questions where declining was the right call, MapEvolve declined 13 times. Always calling the cheapest model, or always calling GPT-5.1, declined 9 times each.
4. **Pick the model.** For each model, a score table says how well it did on similar questions in practice. MapEvolve weighs that expected quality against price and speed, and picks the best trade.

<div style="text-align: center;">
    <img src="/assets/mapevolve/pipeline.svg" width="100%" alt="MapEvolve pipeline. Online, per query: local features, Jev judge, action rules, router, VLM call; the action rules can decline without a VLM call. Offline, before testing: 150 validation cases graded by GPT-5.1 set the score table and thresholds, which are then frozen." />
    <em><br>Fig. 2. <b>One question flows left to right.</b> The score table and thresholds the router uses were set ahead of time on practice questions, then frozen.</em>
</div>

Here is one decision. A user asked about a photo pair of the Tech Tower spire and the Kessler Campanile, two look-alike towers. Jev rated the question as probably hard. GPT-5.1 had a slightly higher expected score, but Gemma 4 31B cost about a twentieth as much, so MapEvolve picked Gemma 4 31B. Both answered correctly. The [step-through demo](/demos/mapevolve/index.html) replays this question and five others.

The "evolve" in the name is about the pool of models, which keeps changing as new models come out. MapEvolve has no trained weights. We built its score table from 150 practice questions answered by all 14 models, then froze it before testing. Adding a new model means one configuration entry and a rerun of the practice set, not retraining a router.

### What we found

<div style="text-align: center;">
    <img src="/assets/mapevolve/cost-accuracy.svg" width="85%" alt="Scatter plot of accuracy against VLM cost per 1,000 queries on a log scale. Economy: 50.5% at $0.061. Balanced: 65.6% at $0.122. Intelligence: 72.9% at $3.778." />
    <em><br>Fig. 3. <b>Accuracy against model cost on 192 Georgia Tech questions.</b> MapEvolve (Balanced) keeps most of GPT-5.1's accuracy at a small fraction of its cost.</em>
</div>

| Strategy | Correct (of 192) | Model cost per 1,000 questions |
|---|---|---|
| Always the cheapest (Gemma 3 4B) | 50.5% | <span>&#36;</span>0.061 |
| MapEvolve | 65.6% | <span>&#36;</span>0.122 |
| Always the best (GPT-5.1) | 72.9% | <span>&#36;</span>3.778 |

MapEvolve kept 90% of GPT-5.1's accuracy for about 3% of its model cost. That figure leaves out the judge, which MapEvolve calls on every question. Counting Jev's cost from a separate run, MapEvolve comes to about <span>&#36;</span>0.30 per 1,000 questions, which is still about 12 times cheaper than always calling GPT-5.1.<sup>1</sup>

It does not win everywhere. On *"Which building is this?"* questions, MapEvolve got 9 of 50 right, against 16 for GPT-5.1. In one miss, Jev rated a photo as easy when it wasn't, so MapEvolve sent it to a cheap model, which didn't identify Tech Tower correctly. A router is only as good as its read of how hard a question is.

Another miss taught us about order. Asked what changed between photos of two *different* Tech Square towers, the stronger models answered "no change," because the question assumed both photos showed one building. The fix is to route a smaller question first: check that the two photos show the same place, and only then ask what changed.

### Why routing matters for my research

MapEvolve's lesson is simple. Most questions don't need the most capable model, and the hard part is knowing which ones do. That idea runs through what I work on: an assistant should spend only what a question needs.

- **Flash-Fusion** answers natural-language questions over sensor data by building checked query plans. It already reuses saved plans for similar questions, which is the cheapest path there is. A direction I want to explore is routing the rest by complexity: a small model for a simple filter or a small change to a saved plan, and a frontier model only for long, multi-step questions.
- **Web agents that work in many languages** may need the same kind of decision. A cheap model might handle a familiar task well and struggle with a page in a language it rarely saw in training. A router could pick by language and task, not only by difficulty.
- **Proactive assistants** that watch data streams over long stretches of time can't call a frontier model on every new event. Deciding when a stronger model is worth paying for is part of making them practical.

These are directions, not results. MapEvolve is the first step: a working router, a clear accounting of what it saves, and an honest list of where it slips.

### Limitations

- **Small and narrow.** This is a class project: one campus, 192 questions, one run. On the 83 questions about buildings held out from development, MapEvolve got 63.9% right and GPT-5.1 got 68.7%.
- **Grading.** GPT-5.1 graded the practice answers and may favor its own outputs. Some reference answers were drafted by AI and still await human review.
- **Costs.** Prices are November 2026 list prices and change often. Costs exclude retries, and the judge's cost comes from a separate run.
- **Comparing photos over time** stays hard for every strategy. The best, GPT-5.1, got 27 of 42.

### Related work

Routing among text-only language models is well studied, from cascades like [FrugalGPT](https://arxiv.org/abs/2305.05176) to learned routers like [RouteLLM](https://arxiv.org/abs/2406.18665). [VL-RouterBench](https://arxiv.org/abs/2512.23562) benchmarks routing among VLMs. MapEvolve adds evidence from the photos themselves, the option to decline before paying for a call, and decisions you can read step by step.

### References

1. Deck from the MapEvolve final presentation, December 2026: judge comparison and best-in-hindsight mix on a separate set of 53 cases (41 world landmarks, 12 Georgia Tech), mean judge score 0–4.
2. The 192-question results come from the [results report](https://github.com/kpatherya/mapevolve/blob/benchmarking-factual-landmarking/reports/mapevolve-aligned-binary-results.html) in the MapEvolve repository. Model prices are OpenRouter list prices from November 2026.
