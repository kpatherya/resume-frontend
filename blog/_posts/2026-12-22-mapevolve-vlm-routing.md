---
layout: post
title: "MapEvolve: A Deterministic Router for an Evolving Pool of VLMs"
date: 2026-12-22 12:00:00 -0500
description: picking one vision-language model per question about Georgia Tech landmarks
excerpt: MapEvolve picks one vision-language model for each question about a Georgia Tech landmark. On 192 campus queries, it answers 65.6% correctly for about 3% of the VLM cost of always calling GPT-5.1, which answers 72.9%.
---
*Special thanks to Selim Tekin and Ling Liu, instructors of CS6220, to TypeSafe for access to Jev, and to the Georgia Tech archive for photos. Here's a [step-through demo](/demos/mapevolve/index.html), replayed from saved runs with no model calls*

### TL;DR: 90% of the accuracy for 3% of the VLM cost

On 192 questions about Georgia Tech landmarks, a router that picks one vision-language model (VLM) per question answered 65.6% correctly for <span>&#36;</span>0.122 per 1,000 queries in VLM cost. Always calling GPT-5.1 answered 72.9% for <span>&#36;</span>3.778. MapEvolve is an early-stage class-project prototype, and none of this is a benchmark SoTA claim.

Three names are used throughout:

- **Balanced** is MapEvolve, our router. For each query, it picks the model with the best trade-off between expected quality, cost and latency.
- **Economy** always calls the cheapest model in the pool, Gemma 3 4B.
- **Intelligence** always calls GPT-5.1, the most accurate model in our earlier evaluation, whatever the cost.

<div style="text-align: center;">
    <img src="/assets/mapevolve/cost-accuracy.svg" width="85%" alt="Scatter plot of accuracy against VLM cost per 1,000 queries on a log scale. Economy: 50.5% at $0.061. Balanced: 65.6% at $0.122. Intelligence: 72.9% at $3.778." />
    <em><br>Fig. 1. <b>Accuracy against cost on 192 Georgia Tech queries.</b> Balanced keeps most of Intelligence's accuracy at a small fraction of its VLM cost. Cost is VLM calls only.</em>
</div>

| Strategy | Accuracy (n = 192) | VLM cost per 1,000 queries |
|---|---|---|
| Economy | 50.5% (97) | <span>&#36;</span>0.061 |
| Balanced | 65.6% (126) | <span>&#36;</span>0.122 |
| Intelligence | 72.9% (140) | <span>&#36;</span>3.778 |

Balanced reaches 90% of Intelligence's accuracy (65.6 / 72.9) at 1/31 of its VLM cost. Against Economy, it adds 15.1 points for twice the cost. The gap to Intelligence is 7.3 points, so this is most of the frontier's accuracy, not all of it.

**The cost headline leaves out the judge.** Balanced calls a hosted judge model, TypeSafe's Jev, on every query. In a separate 53-case run, a Jev call cost about <span>&#36;</span>0.00018, or about <span>&#36;</span>0.18 per 1,000 queries.<sup>1</sup> That is more than Balanced's own VLM cost. All in, Balanced costs about <span>&#36;</span>0.30 per 1,000 queries, so the saving against Intelligence is about 12.5×, not 31×. Both figures assume the hosted Jev API we used. Jev can also run locally, which we have not costed.

At scale, the difference adds up. This table is illustrative arithmetic at November 2026 list prices, not a measurement:

| Strategy | 1M queries a month | 10M queries a month |
|---|---|---|
| Economy | <span>&#36;</span>61 | <span>&#36;</span>610 |
| Balanced, VLM only | <span>&#36;</span>122 | <span>&#36;</span>1,220 |
| Balanced, with Jev | <span>&#36;</span>302 | <span>&#36;</span>3,020 |
| Intelligence | <span>&#36;</span>3,778 | <span>&#36;</span>37,780 |

A campus app, or any product that answers questions about photos, pays this bill every month. Around <span>&#36;</span>300 a month is a feature, and around <span>&#36;</span>3,800 is a budget line someone has to defend.

We evaluate accuracy first and cost second. Balanced does not win everywhere. It loses to Intelligence on landmark identification, and no strategy is good at time comparison (see Results). We make no latency claim: the measurements so far come from one run and need a closer look.

### Not every VLM is the same

Campus questions range from reading a sign to distinguishing look-alike towers across decades. The best model depends on the task.

We grouped the questions into four classes:

| Class | Example | Main risk | Signal the router uses |
|---|---|---|---|
| Landmark identification (n = 50) | "Which building is this?" | A confident wrong name | Query type, visual expertise |
| Cross-view matching (n = 50) | "Do these two photos show the same building?" | Look-alike facades | SIFT and RANSAC inliers |
| Time comparison (n = 42) | "What changed between these two images?" | A viewpoint shift read as change | EXIF dates |
| Factual retrieval (n = 50) | "When was this built?" | Invented dates | Need for retrieval or records |

The labelled difficulty tiers are easy (49 queries), moderate (60) and hard (83). Hard cases are oversampled on purpose: archive or monochrome photos, large time gaps, look-alike buildings, conflicting dates and missing evidence.

Models also vary in multi-image reasoning. On MuirBench, GPT-4o scored 68.0%, while open-source models trained on single images stayed below 33.3%.<sup>2</sup> Familiarity with Georgia Tech landmarks may also depend on a model's pretraining.

The failures make the differences concrete. On photos of George/Scheller Tower and the Scheller College of Business, both Gemma 3 models treated the word "Scheller" as proof they showed the same building. Across 20 cross-view pairs of different buildings, Economy was wrong 13 times, Balanced 6 and Intelligence 2.

Models can also have the facts and still draw the wrong conclusion. Asked whether the Kendeda Building "opened in 2021," Gemma 3 4B repeated the record's dates but still said the caption was accurate. Gemma 4 31B got it right at about 1/33 of GPT-5.1's cost.

The accuracy gap grows with query difficulty:

<div style="text-align: center;">
    <img src="/assets/mapevolve/accuracy-by-difficulty.svg" width="85%" alt="Grouped bar chart of accuracy by labelled difficulty. Easy, n = 49: Economy 40, Balanced 39, Intelligence 40 correct. Moderate, n = 60: Economy 30, Balanced 39, Intelligence 45. Hard, n = 83: Economy 27, Balanced 48, Intelligence 55." />
    <em><br>Fig. 2. <b>Accuracy by labelled difficulty.</b> On easy queries, the cheapest model is as good as GPT-5.1. On hard ones, Economy falls to 27 of 83 and Balanced recovers most of the gap.</em>
</div>

On easy queries, each strategy gets about 40 of 49 right. On hard queries, Economy gets 27 of 83, Balanced 48 and Intelligence 55.

The evaluation combines 92 image-pair queries using archive and phone photos with 100 single-image questions about 51 photos of 11 landmarks. Of the 192 total queries, 109 come from development buildings and 83 from held-out buildings; see the limitation below on the split.

### How MapEvolve works

<div style="text-align: center;">
    <img src="/assets/mapevolve/pipeline.svg" width="100%" alt="MapEvolve pipeline. Online, per query: local features, Jev judge, action rules, router, VLM call; the action rules can decline without a VLM call. Offline, before testing: 150 validation cases graded by GPT-5.1 set the score table and thresholds, which are then frozen." />
    <em><br>Fig. 3. <b>One query flows left to right.</b> The offline loop sets every number the router uses, and no weights are trained.</em>
</div>

A query includes a question, one or two images, and sometimes a supplied record. It passes through five steps:

1. **Local features** (about 0.17 s on an M-series Mac): SIFT/RANSAC, color histograms, dHash and EXIF dates.
2. **Jev** answers seven typed questions in one call (about 0.15 s), returning probabilities for query type, difficulty, expertise and required actions.
3. **Action rules** choose whether to decline, use tools, retrieve, verify or answer.
4. **The router** scores eligible models and selects one.
5. **The VLM** answers through OpenRouter with evidence in JSON.

The key design choice is *Jev describes; policy decides*. Jev never names a model; a deterministic policy maps its output to a VLM.

**The action comes before the model.** If Jev says the inputs cannot answer the question and no tool applies, MapEvolve declines before a VLM call. Retrieval also limits what the system will answer (see Limitations).

**The router.** For each model $m$, it estimates quality from Jev's probabilities and an offline score table:

$$
\begin{aligned}
Q(m) ={}& \sum_t \sum_d P(\text{type}=t) \\
&\cdot P(\text{difficulty}=d)\,\bar{q}(m,t,d) \\
&- 0.10\,r_{\text{unsupported}}(m)
\end{aligned}
$$

$$
\begin{aligned}
m^* &= \arg\max_m \bigl(0.60\,Q(m) \\
&\qquad - 0.25\,C(m) - 0.15\,L(m)\bigr)
\end{aligned}
$$

Here $\bar{q}$ is the mean validation grade for that model, query type and difficulty, scaled to 0–1; $r_{\text{unsupported}}$ is its unsupported-claim rate. $C$ and $L$ are log-scaled cost and latency, also scaled to 0–1.

For the Tech Tower spire and Kessler Campanile pair, Jev put $P(\text{hard})$ at 0.58. GPT-5.1 had the highest adjusted quality (0.746), but Gemma 4 31B (0.659) won on utility, 0.319 against 0.240, because it cost about 1/20 as much. Both answered correctly.

The [step-through demo](/demos/mapevolve/index.html) replays this pair and five other saved queries, from local features to each strategy's answer.

| Strategy | How it picks a model |
|---|---|
| Economy | Always Gemma 3 4B |
| Balanced | Highest $0.60Q - 0.25C - 0.15L$ for this query |
| Intelligence | Always GPT-5.1 |

Two other router settings are not headline strategies: quality-floor mode (cheapest model with $Q \geq 0.70$) and accuracy mode (highest $Q$ within a <span>&#36;</span>0.05 budget).

**Calibration needs no training run.** We built the score table and action thresholds from 150 validation cases (5 query types × 3 difficulties × 10), answered by 14 VLMs. GPT-5.1 graded the answers from 0 to 4; sparse cells were shrunk toward each model's overall mean. We then froze the settings and ran the test once.

Adding a model takes one YAML entry and a benchmark rebuild, not retraining. Decisions expose their probabilities and scores. The estimates can still be brittle: stale prices changed a model choice, and sparse validation cells can mislead.

The changes that moved the numbers were small and specific. All were measured on validation or pilot runs, never on the test set:

| Change | Effect |
|---|---|
| Send images to Jev | Action accuracy 0.42 → 0.89 |
| Tune action thresholds on validation | Action accuracy 0.48 → 0.90 (pilot) |
| Use $P(\text{cross-view})$ instead of Jev's verify flag | Verify flag was near chance (AUC 0.54) |
| VLM prompt v2 → v3 | Landmark answers stopped hedging |

**The front end is cheap.** Features take 0.17 s, Jev 0.15 s, and rules plus routing 82 µs. The VLM call dominates (5.6 s median, 17 s at the 90th percentile). This is one-run timing, not a strategy comparison.

The code also has a leakage guard. Labels such as the ground truth, rubric or difficulty can never reach Jev or the router.

### Results

Balanced nearly matches Intelligence on factual retrieval and time comparison, but underperforms on landmark identification. All strategies struggle with time comparison.

| Query class | Intelligence | Balanced | Economy |
|---|---|---|---|
| Cross-view matching (n = 50) | 94% (47) | 84% (42) | 58% (29) |
| Time comparison (n = 42) | 64.3% (27) | 61.9% (26) | 35.7% (15) |
| Landmark identification (n = 50) | 32% (16) | 18% (9) | 20% (10) |
| Factual retrieval (n = 50) | 100% (50) | 98% (49) | 86% (43) |
| All, each query weighted equally (n = 192) | 72.9% (140) | 65.6% (126) | 50.5% (97) |

Answers receive binary grades. With 50 queries, a 10-point gap is only five answers.

**Where routing pays.** Balanced gets 49/50 on factual retrieval vs. Intelligence's 50/50, and 26/42 on time comparison vs. 27/42. It beats Economy by 11 answers on time comparison. Factual queries include records or metadata, so they test evidence use, not visual recall.

**Where it under-buys.** Balanced gets 9/50 on landmark identification, below Intelligence (16) and Economy (10); on hard cases it gets 1/15 vs. Intelligence's 4/15. In one failure, Jev rated a moderate photo as easy, so Balanced chose a cheap model that did not identify Tech Tower correctly.

On the single-image set, Balanced sent 6/32 easy queries to Gemma 3 4B, but only 1/33 hard ones.

Of 18 queries where abstaining was correct, Balanced did so 13 times; each baseline did so 9 times.

On a separate 53-case set, an oracle that picks the best model in hindsight scored 3.87/4 vs. GPT-5.1's 3.58, at 36% of its cost.<sup>1</sup>

**Jev is a cheap judge.** On those cases, Jev took 0.15 s vs. GPT-5.1's 2.4 s and cost about 27× less per call. Routing scores were statistically indistinguishable across judge models (the 95% bootstrap intervals included zero). With a GPT-5.1 judge, Balanced cost <span>&#36;</span>0.0051 per query, more than GPT-5.1 direct at <span>&#36;</span>0.0045.<sup>1</sup>

Two cases illustrate the trade-offs.

**Kendeda caption.** Asked whether the building "opened in 2021," Jev rated the query hard (0.98), and Balanced chose Gemma 4 31B:

| Strategy | Model | Right? | Cost per 1,000 |
|---|---|---|---|
| Economy | Gemma 3 4B | No: "accurate" | <span>&#36;</span>0.052 |
| Balanced | Gemma 4 31B | Yes: not accurate | <span>&#36;</span>0.109 |
| Intelligence | GPT-5.1 | Yes: not accurate | <span>&#36;</span>3.645 |

**Coda and George Tower.** Asked what changed between photos of two different Tech Square towers, Jev rated the query hard (0.65), but the time-comparison prompt assumed one building:

| Strategy | Model | Right? | Cost per 1,000 |
|---|---|---|---|
| Economy | Gemma 3 4B | Yes, vaguely: "a shift in the building" | <span>&#36;</span>0.092 |
| Balanced | Gemma 4 31B | No: no change | <span>&#36;</span>0.134 |
| Intelligence | GPT-5.1 | No: no change | <span>&#36;</span>4.884 |

Similar glass facades and a "Technology Square" sign led both stronger models to answer "no change." The pipeline does not verify that the images show the same place first; that is the next fix to test.

### Related work

Text-only routers choose among LLMs from the prompt. MapEvolve also needs image-pair evidence and the option to decline.

| Work | What it routes, and how | What differs for MapEvolve |
|---|---|---|
| [FrugalGPT](https://arxiv.org/abs/2305.05176) (2023) | A cascade of LLMs that escalates when an answer scores low | Picks one model up front, so it pays for one call |
| [Hybrid LLM](https://arxiv.org/abs/2404.14618) (2024) | A trained classifier sends each query to a small or a large model | Chooses among 14 models and can decline |
| [RouteLLM](https://arxiv.org/abs/2406.18665) (2024) | Strong-or-weak routing learned from human preference data | No learned router; a score table and thresholds only |
| [RouterBench](https://arxiv.org/abs/2403.12031) (2024) | A benchmark of 405K outcomes across LLMs, with the AIQ metric | We have not computed AIQ (see below) |
| [LLMRouterBench](https://arxiv.org/abs/2601.07206) (2026) | Finds that several recent routers, including commercial ones, fail to reliably beat a simple baseline | Why we always report Intelligence and Economy |
| [VL-RouterBench](https://arxiv.org/abs/2512.23562) (CVPR 2026) | A benchmark for routing among 17 VLMs (15 open-source, 2 API) | Adds image-pair evidence and the option to decline |
| [MHR-Router](https://arxiv.org/abs/2610.13278) (2026) | VLM routing from retrieved success and failure memories | Deterministic and inspectable; no learned scorer |
| [HyDRA](https://arxiv.org/abs/2605.17106) (2026) | Scoring heads for reasoning, code generation, debugging and tool use; models added by configuration, no retraining | Also adds models by configuration; HyDRA targets code, reasoning and tool-use tasks |

MapEvolve is not the only router whose pool can change without retraining. HyDRA and MHR-Router share that property. What it adds is acting before routing (decline, verify or retrieve before a paid call), image-pair evidence from SIFT, RANSAC and EXIF, and decisions that can be read step by step.

RouterBench's AIQ is the area under a router's cost-quality curve. Plot each strategy as a point (cost, quality), take the non-decreasing convex hull, and average its quality over the cost range. A router that buys more quality per dollar has a higher AIQ. For MapEvolve, the points would be Balanced, Economy, Intelligence and the router's other modes. We have not computed it, so we report no AIQ value.

### Limitations

- **Small, narrow evaluation.** One campus, one run at temperature 0. Of 192 queries, 109 came from development buildings; on the 83 held-out queries, Balanced scored 63.9% (53) vs. Intelligence's 68.7% (57). The single-image split was assigned after its run, and 34 cases reuse earlier images.
- **Labels and grading.** AI-drafted single-image references await human review. GPT-5.1 graded the validation answers and may favor its own outputs.
- **Incomplete costs.** Headline costs exclude Jev, retries and evaluation. GPT-5.1 costs use token estimates; other calls use OpenRouter reports. Prices change.
- **Fourteen-model pool.** One model's score relied on a six-case fallback, so its estimate is uncertain.
- **Routing and latency.** Easy queries sometimes get stronger models than needed. Router overhead is not diagnosed, so we make no latency claim. Time comparison remains weak for every strategy (best: Intelligence, 27/42).
- **Scope check is preliminary.** A local campus-image search requires at least 40 SIFT/RANSAC inliers and a 0.70 inlier ratio. In a pilot of 18 Tech Tower queries against 66 images, it matched 3 and abstained on 15, with no false positives. This small corpus cannot establish general reliability.

### What we'd test next

Next, we will route sub-tasks: verify that two images show the same place before asking what changed, then test a cascade that calls a second model only when the first answer looks weak.

### References

1. Deck from the MapEvolve final presentation, December 2026: judge comparison and oracle on a separate set of 53 cases (41 world landmarks, 12 Georgia Tech), mean judge score 0–4.
2. Fei Wang et al. MuirBench: A Comprehensive Benchmark for Robust Multi-image Understanding. ICLR, 2025. [arXiv:2406.09411](https://arxiv.org/abs/2406.09411).

Model prices are OpenRouter list prices from November 2026. The 192-query results come from the [results report](https://github.com/kpatherya/mapevolve/blob/benchmarking-factual-landmarking/reports/mapevolve-aligned-binary-results.html) in the MapEvolve repository.
