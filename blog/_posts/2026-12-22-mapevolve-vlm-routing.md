---
layout: post
title: "MapEvolve: A Deterministic Router for an Evolving Pool of VLMs"
date: 2026-12-22 12:00:00 -0500
description: picking one vision-language model per question about Georgia Tech landmarks
excerpt: MapEvolve picks one vision-language model for each question about a Georgia Tech landmark. On 192 campus queries, it answers 65.6% correctly for about 3% of the VLM cost of always calling GPT-5.1, which answers 72.9%.
---
*Şamil Namli, Alejandro Hernandez, Shaktik Bhattacharyya and Kausar Patherya*<br>
*Class project. Special thanks to Selim Tekin and Ling Liu, to TypeSafe for access to Jev, and to the Georgia Tech archive for photos.*<br>
*[Code](https://github.com/kpatherya/mapevolve) · [Results report (HTML source on GitHub)](https://github.com/kpatherya/mapevolve/blob/benchmarking-factual-landmarking/reports/mapevolve-aligned-binary-results.html)*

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

Campus questions range from "read the sign on this building" to "tell two look-alike towers apart across decades". Which model is right changes with the question.

We grouped the questions into four classes:

| Class | Example | Main risk | Signal the router uses |
|---|---|---|---|
| Landmark identification (n = 50) | "Which building is this?" | A confident wrong name | Query type, visual expertise |
| Cross-view matching (n = 50) | "Do these two photos show the same building?" | Look-alike facades | SIFT and RANSAC inliers |
| Time comparison (n = 42) | "What changed between these two images?" | A viewpoint shift read as change | EXIF dates, need to verify |
| Factual retrieval (n = 50) | "When was this built?" | Invented dates | Need for retrieval or records |

The labelled difficulty tiers are easy (49 queries), moderate (60) and hard (83). Hard cases are oversampled on purpose: archive or monochrome photos, large time gaps, look-alike buildings, conflicting dates and missing evidence.

Models differ on these questions for three reasons:

- **Visual detail.** Smaller models may miss fine cues such as signage or subtle structural change. [VERIFY: the deck attributes this to coarser image patches in smaller models; find a source or cut]
- **Multi-image reasoning.** Models trained mostly on single images struggle to compare views. On MuirBench, GPT-4o scored 68.0%, while open-source models trained on single images stayed below 33.3%.<sup>2</sup>
- **Pretrained knowledge.** Whether a model recognizes a Georgia Tech building out of the box depends on what it was trained on.

The failures show this concretely. Small models treat text they can read as identity. Shown the George/Scheller Tower entrance and the Scheller College of Business entrance, both Gemma 3 models cited the word "Scheller" and called them the same building. Across the 20 cross-view pairs that show different buildings, Economy was wrong 13 times, Balanced 6 times and Intelligence twice.

Small models can also have the facts and fail the reasoning. Asked whether a caption saying the Kendeda Building "opened in 2021" was accurate, Gemma 3 4B restated the record's three dates (completion in 2019, first classes in 2020, certification in 2021) and still called the caption accurate. Gemma 4 31B got it right for 1/33 of GPT-5.1's cost.

The gap between models grows with difficulty, and that gap is what routing exploits:

<div style="text-align: center;">
    <img src="/assets/mapevolve/accuracy-by-difficulty.svg" width="85%" alt="Grouped bar chart of accuracy by labelled difficulty. Easy, n = 49: Economy 40, Balanced 39, Intelligence 40 correct. Moderate, n = 60: Economy 30, Balanced 39, Intelligence 45. Hard, n = 83: Economy 27, Balanced 48, Intelligence 55." />
    <em><br>Fig. 2. <b>Accuracy by labelled difficulty.</b> On easy queries, the cheapest model is as good as GPT-5.1. On hard ones, Economy falls to 27 of 83 and Balanced recovers most of the gap.</em>
</div>

On easy queries, all three strategies get about 40 of 49 right, so paying for GPT-5.1 buys nothing. On hard queries, Economy gets 27 of 83, Balanced 48 and Intelligence 55.

The data comes in two sets. The image-pair set has 92 scored queries built from Georgia Tech archive photos and our own phone photos from November 2026. The single-image set has 100 queries over 51 photos of 11 landmarks. [VERIFY: the deck gives 14 buildings for the pair set on one slide and 13 on another] Queries are split by building, never by photo: 109 come from development buildings and 83 from held-out buildings.

### How MapEvolve works

<div style="text-align: center;">
    <img src="/assets/mapevolve/pipeline.svg" width="100%" alt="MapEvolve pipeline. Online, per query: local features, Jev judge, action rules, router, VLM call; the action rules can decline without a VLM call. Offline, before testing: 150 validation cases graded by GPT-5.1 set the score table and thresholds, which are then frozen." />
    <em><br>Fig. 3. <b>One query flows left to right.</b> The offline loop sets every number the router uses, and no weights are trained.</em>
</div>

A query is a question plus one or two images, and sometimes a supplied record. It passes through five steps:

1. **Local features**, computed in about 0.17 s on an M-series Mac before any paid call: SIFT keypoints with a RANSAC geometric check, colour-histogram similarity, a perceptual hash (dHash) and EXIF dates. They describe the pair without revealing the answer.
2. **The Jev judge** answers seven typed questions in one call of about 0.15 s: query type, difficulty, visual expertise, and whether the query needs retrieval, pair verification or external tools, or can be answered from the inputs. Each answer is a probability distribution, not a single label.
3. **Action rules**, checked in order, where the first one that fires decides: decline, use tools, retrieve, verify, or answer.
4. **The router** scores every eligible model and picks one.
5. **The VLM call** goes through OpenRouter and returns a JSON answer with its evidence.

The design rule is *Jev describes, policy decides*. Jev never names a model. A deterministic policy maps its typed output to a VLM.

**The action comes before the model.** If Jev says the inputs cannot answer the question and no tool applies, MapEvolve declines without calling a VLM, which costs no tokens. This is the main difference from text-only routers, which always pick some model. The retrieval step also limits what the system will answer (see Limitations).

**The router.** For each model *m*, the router estimates expected quality from Jev's probabilities and a score table built offline:

    Q(m) = Σ_t Σ_d  P(type = t) · P(difficulty = d) · q̄(m, t, d)  −  0.10 · unsupported-claim rate(m)

    Balanced picks  argmax_m  0.60 · Q(m) − 0.25 · cost(m) − 0.15 · latency(m)

Here q̄ is a model's mean grade on validation cases of that type and difficulty, scaled to 0–1. Cost and latency are log-scaled to 0–1 across the eligible models, so the cheapest or fastest model scores 0 and the most expensive or slowest scores 1.

For the Tech Tower spire and Kessler Campanile pair, for example, Jev put P(hard) at 0.58. GPT-5.1 had the highest adjusted quality (0.746), but Gemma 4 31B (0.659) won on utility, 0.319 against 0.240, because it cost about 1/20 as much. Both answered correctly.

| Strategy | How it picks a model |
|---|---|
| Economy | Always Gemma 3 4B |
| Balanced | The highest 0.60 · quality − 0.25 · cost − 0.15 · latency for this query |
| Intelligence | Always GPT-5.1 |

The router also has two internal settings that this post doesn't evaluate as headline strategies: a 0.70-quality-floor mode (the cheapest model with Q ≥ 0.70) and an accuracy mode (the highest Q within a <span>&#36;</span>0.05 budget). They are not the Economy and Intelligence baselines.

**Calibration needs no training run.** The only things fit on data are the score table and the action thresholds. We built both from 150 validation cases (5 query types × 3 difficulties × 10 cases), answered by 14 VLMs for about 2,100 answers. GPT-5.1 graded each answer from 0 to 4 against reference points. Cells with only a few cases are shrunk toward the model's overall mean. Then the settings were frozen and the test queries run once.

This has three practical benefits:

- **The pool can change cheaply.** Adding a VLM is one YAML entry and a benchmark rebuild. Jev and the policy are not retrained.
- **Every decision is inspectable.** Each step shows its probabilities and scores, which the demo displays.
- **The failure modes are visible.** A stale cost table once made the 0.70-floor mode pick Gemma 3 27B over Gemma 4 31B. The table estimated <span>&#36;</span>0.12 per 1,000 queries against <span>&#36;</span>0.20, but measured costs were about the same. Thin cells also give shaky estimates: one wrong pick came from a cell with only three similar past cases.

The changes that moved the numbers were small and specific. All were measured on validation or pilot runs, never on the test set:

| Change | Effect |
|---|---|
| Send the images to Jev, not just the text | Action accuracy 0.42 → 0.89 |
| Search the action thresholds on validation | Action accuracy 0.48 → 0.90 (pilot run) |
| Use P(cross-view) instead of Jev's own verify flag | The verify flag was at chance (AUC 0.54) |
| VLM prompt v2 → v3 | Landmark answers stopped hedging |

**The front end is cheap.** Local features take about 0.17 s, the Jev call about 0.15 s, and the rules and router 82 µs. The VLM call dominates, with a median of 5.6 s and a 90th percentile of 17 s. This is a breakdown from one run, not a latency comparison between strategies.

The code also has a leakage guard. Labels such as the ground truth, rubric or difficulty can never reach Jev or the router.

### Results

Balanced stays close to Intelligence on factual retrieval and time comparison at a small fraction of the cost. It under-buys on landmark identification, and nothing in the pool is good at time comparison.

| Query class | Intelligence | Balanced | Economy |
|---|---|---|---|
| Cross-view matching (n = 50) | 94% (47) | 84% (42) | 58% (29) |
| Time comparison (n = 42) | 64.3% (27) | 61.9% (26) | 35.7% (15) |
| Landmark identification (n = 50) | 32% (16) | 18% (9) | 20% (10) |
| Factual retrieval (n = 50) | 100% (50) | 98% (49) | 86% (43) |
| All, each query weighted equally (n = 192) | 72.9% (140) | 65.6% (126) | 50.5% (97) |

Each answer is graded right or wrong, with no partial credit. Small samples matter: with n = 50, a 10-point gap is 5 queries.

**Where routing pays.** On factual retrieval, Balanced matches Intelligence within one query (49 against 50 of 50). On time comparison, it is one query behind (26 against 27 of 42) and gets 11 more right than Economy. The factual questions supply a building record or capture metadata, so these scores measure use of supplied evidence, not recall of history from pixels.

**Where it under-buys.** On landmark identification, Balanced gets 9 of 50, below both Intelligence (16) and Economy (10). On hard landmark queries, it gets 1 of 15 against 4 of 15. In the failure we looked at most closely, Jev called a moderate photo easy, so Balanced stayed on a cheap model that described the building without naming it. In that case, every model read "TECH" on a red-brick tower. GPT-5.1 named Tech Tower, Gemma 3 27B described it without a name, and Gemma 3 4B said "Buchanan Tower at Virginia Tech".

**Routing adapts to difficulty.** On the single-image set, Balanced sent 6 of 32 easy queries to Gemma 3 4B, but only 1 of 33 hard ones.

**Balanced abstains more often when it should.** Of the 18 queries whose correct answer is to abstain, Balanced abstained correctly on 13. Every other strategy managed 9.

**There is headroom.** On a separate 53-case set scored 0–4 by a judge, an oracle that picks the best model in hindsight scored 3.87 against 3.58 for GPT-5.1, at 36% of its cost.<sup>1</sup> A better router, not only a better model, is worth building.

**Jev is a cheap judge.** On the same 53 cases, we swapped Jev for GPT-5.1 as the judge, with the same seven questions, thresholds and router.<sup>1</sup> Jev took 0.15 s per judgement against 2.4 s for GPT-5.1, and was about 27× cheaper per call. Routing quality did not change: for every routing mode, the 95% bootstrap interval of the per-case score difference includes zero. With a GPT-5.1 judge, Balanced costs <span>&#36;</span>0.0051 per query, more than calling GPT-5.1 directly (<span>&#36;</span>0.0045).

Two examples show the range.

**It works: the Kendeda caption.** *"A caption says this building opened in 2021. Is that accurate?"* Jev called it hard (0.98). For hard factual questions, Gemma 3 4B's expected quality drops, so Balanced moved up to Gemma 4 31B:

| Strategy | Model | Right? | Cost per 1,000 |
|---|---|---|---|
| Economy | Gemma 3 4B | No: "accurate" | <span>&#36;</span>0.052 |
| Balanced | Gemma 4 31B | Yes: not accurate | <span>&#36;</span>0.109 |
| Intelligence | GPT-5.1 | Yes: not accurate | <span>&#36;</span>3.645 |

**It fails: Coda against George Tower.** *"What changed between these two images?"* The photos show two different glass towers in Tech Square. Jev called it hard (0.65), and the time-comparison prompt assumes one place:

| Strategy | Model | Right? | Cost per 1,000 |
|---|---|---|---|
| Economy | Gemma 3 4B | Yes, vaguely: "a shift in the building" | <span>&#36;</span>0.092 |
| Balanced | Gemma 4 31B | No: no change | <span>&#36;</span>0.134 |
| Intelligence | GPT-5.1 | No: no change | <span>&#36;</span>4.884 |

Shared glass architecture and a "Technology Square" sign led both stronger models to "same complex". No step checks whether the two photos show the same place before asking what changed. The fix to test is to run cross-view matching before every time comparison.

### Related work

Text-only routers choose among LLMs from the prompt. MapEvolve also needs image-pair evidence and the option to decline.

| Work | What it routes, and how | What differs for MapEvolve |
|---|---|---|
| [FrugalGPT](https://arxiv.org/abs/2305.05176) (2023) | A cascade of LLMs that escalates when an answer scores low | Picks one model up front, so it pays for one call |
| [Hybrid LLM](https://arxiv.org/abs/2404.14618) (2024) | A trained classifier sends each query to a small or a large model | Chooses among 15 models and can decline |
| [RouteLLM](https://arxiv.org/abs/2406.18665) (2024) | Strong-or-weak routing learned from human preference data | No learned router; a score table and thresholds only |
| [RouterBench](https://arxiv.org/abs/2403.12031) (2024) | A benchmark of 405K outcomes across LLMs, with the AIQ metric | We have not computed AIQ (see below) |
| [LLMRouterBench](https://arxiv.org/abs/2601.07206) (ACL Findings 2026) | Finds many routers fail to beat the best single model | Why we always report Intelligence and Economy |
| [VL-RouterBench](https://arxiv.org/abs/2512.23562) (CVPR 2026) | 17 VLMs; single-image routing | Two-image queries and abstention |
| [MHR-Router](https://arxiv.org/abs/2610.13278) (2026) | VLM routing from retrieved success and failure memories | Deterministic and inspectable; no learned scorer |
| [HyDRA](https://arxiv.org/abs/2605.17106) (2026) | Capability heads; models added by configuration, no retraining | Also adds models by configuration; HyDRA routes text and code tasks |

MapEvolve is not the only router whose pool can change without retraining. HyDRA and MHR-Router share that property. What it adds is acting before routing (decline, verify or retrieve before a paid call), image-pair evidence from SIFT, RANSAC and EXIF, and decisions that can be read step by step.

RouterBench's AIQ is the area under a router's cost-quality curve. Plot each strategy as a point (cost, quality), take the non-decreasing convex hull, and average its quality over the cost range. A router that buys more quality per dollar has a higher AIQ. For MapEvolve, the points would be Balanced, Economy, Intelligence and the router's other modes. We have not computed it, so we report no AIQ value.

### Limitations

- **One campus, one run.** The test covers 192 queries on one campus, from a single run at temperature 0.
- **Part of the test set was used for tuning.** The 192 queries include 109 from development buildings. On the 83 held-out queries, Balanced answers 63.9% (53) and Intelligence 68.7% (57). The single-image split was assigned after its run, and 34 of those cases reuse earlier images.
- **Labels and grading.** The single-image references were drafted by an AI model and still await human review. GPT-5.1 graded the validation answers behind the score table, and it is also the strongest model in the pool, so it may favour its own answers.
- **Cost.** The headline counts VLM calls only. It leaves out Jev, retries and evaluation. On the image-pair set, GPT-5.1 was called directly and its cost is estimated from token counts, while the other calls use OpenRouter-reported cost. The cost table can go stale as prices change.
- **Pool size.** Fifteen models were eligible at test time, but the validation set covered 14 of them. Kimi K2.5 was scored from a 6-case fallback. [VERIFY: confirm whether to describe the pool as 14 or 15 VLMs]
- **Easy queries sometimes go to stronger models**, which costs more than needed.
- **Latency.** We have not yet diagnosed the router's latency overhead, so we make no latency claim.
- **Time comparison is weak for every strategy.** Intelligence's 64.3% (27 of 42) is the best of the three.
- **The retrieval step is a scope check, and only a pilot.** Before answering, MapEvolve can search a local campus image index (SIFT and RANSAC, accepting a match only with at least 40 inliers and an inlier ratio of at least 0.70). This keeps the system to Georgia Tech landmarks, which limits misuse of an expensive system for unrelated requests. In the pilot, 18 Tech Tower queries against 66 campus images returned 3 matches and 15 abstentions, with no false positives. The corpus is too small to show this works in general.

### What we'd test next

The next step is to route sub-tasks, not whole queries: split a query into steps, send each to the best model, and pass results along in sequence or in parallel. The Coda and George Tower failure is already a two-step workflow in disguise. The first experiment is to run cross-view matching before every time comparison and only ask what changed if the two photos show the same building. After that, FrugalGPT-style cascades could use a second model only when the first answer looks weak.

### References

1. Deck from the MapEvolve final presentation, December 2026: judge comparison and oracle on a separate set of 53 cases (41 world landmarks, 12 Georgia Tech), mean judge score 0–4. These numbers come from a different test set and metric than the 192-query results and are not combined with them.
2. Fei Wang et al. MuirBench: A Comprehensive Benchmark for Robust Multi-image Understanding. ICLR, 2025. [arXiv:2406.09411](https://arxiv.org/abs/2406.09411).

Model prices are OpenRouter list prices from November 2026. The 192-query results come from the [aligned binary results report](https://github.com/kpatherya/mapevolve/blob/benchmarking-factual-landmarking/reports/mapevolve-aligned-binary-results.html) in the MapEvolve repository.
