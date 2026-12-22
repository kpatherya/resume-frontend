---
layout: post
title: "Sting-Sense: Asking Questions of Bus Telemetry with LLMs"
date: 2026-12-21 12:00:00 -0500
description: natural-language queries over campus bus sensor data
excerpt: Sting-Sense summarizes bus sensor data on the device, groups it into driving profiles in the cloud, and hands an LLM only the few hundred tokens it needs to answer a question. On a university bus fleet, it cuts latency by 95% and token usage and cost by 98% compared with sending raw data to the LLM.
---
<div style="text-align: center;">
    <img src="/images/mci/stinger-run-img.png" width="60%" alt="A campus bus driving toward the camera" />
    <em><br>Fig. 1. <b>Where the data comes from:</b> a campus bus. Sting-Sense collects GPS and accelerometer readings from vehicles like this one and lets people ask questions about them in plain language.</em>
</div>

Picture a fleet manager responsible for a city's buses. To keep riders safe, they want to find aggressive driving, such as harsh braking and harsh acceleration. The buses already carry sensors that stream GPS and accelerometer readings. The question is how to get from those readings to an answer.

Two things stand in the way.

**Collecting the data is expensive.** A data collection network needs hardware, connectivity and a cloud backend, and projects can take months and cost hundreds of thousands of dollars.<sup>1</sup> City-wide fleets produce terabytes of sensor data a day.<sup>2</sup> Most of it is too low-level to be useful as it stands.

**Analyzing the data is slow.** The usual route is an ETL pipeline into a database, followed by analysts writing queries to hunt for patterns. Telling sensor noise apart from an aggressive driving event takes technical and domain expertise, so the fleet manager ends up sitting with a data team and iterating on queries for hours or days.<sup>3,4</sup>

LLMs look like a way around the second problem. In principle, the manager could hand the sensor data to a model and ask about unsafe driving directly. In practice, raw telemetry is a poor fit for an LLM:

- **Context windows run out.** Long time spans get truncated.
- **Cost grows with data volume.** Every reading is billed as input tokens.
- **Latency grows with input size.** Large prompts are too slow for interactive use.

As a rough estimate, an enterprise IoT deployment that processes a trillion packets a year would generate about $1.25 \times 10^{13}$ tokens a month, or about <span>$</span>375M a month in input costs at standard API pricing. At that rate, even a one-million-token context window fills in about 0.21 seconds.

Raw numbers also carry no meaning on their own. A prompt full of readings like `(33.7756, -88.3963)` and `(ax: 0.23, ay: -0.45, az: 9.81)` doesn't tell the model that the bus was *near Union Square* or that it was *driving smoothly*. Given data like that, LLMs fall back on surface-level matching or make things up.

### What goes wrong with the obvious approach

Take a single bus on an 8-hour shift, sampled once per second. That's 28,800 data points. At roughly 20 tokens per point (coordinates, accelerometer values and a timestamp), one vehicle produces about 576,000 tokens per shift.

The manager has to cut that down somehow, and every way of cutting it has a cost:

| Sample | Tokens | What happens |
|---|---|---|
| 100 points (about 1.5 minutes) | ~2,000 | Fast, but too narrow to see patterns like the morning rush |
| 5,000 points | ~100,000 | <span>$</span>3.00 per query at <span>$</span>0.03 per 1,000 input tokens, several seconds of latency |
| 28,800 points (full shift) | ~576,000 | <span>$</span>17.28 per query, near or past the context limit |

The takeaway is that an LLM needs curated, high-level summaries, chosen for the question being asked. Today's workflows have no step that does that choosing.

### How Sting-Sense works

<div style="text-align: center;">
    <img src="/assets/sting-sense/query-flow.png" width="95%" alt="Sting-Sense query flow: a user's question is scored against task categories, a planner fetches clustered edge data and formats a summary, and the LLM answers from that summary" />
    <em><br>Fig. 2. <b>Sting-Sense at a glance:</b> sensor data is summarized on the device and grouped by driving behavior in the cloud. When a user asks a question, Sting-Sense works out which analysis it calls for and puts only the relevant summary into the LLM prompt. The hotspot values shown are an example.</em>
</div>

Sting-Sense rests on two ideas.

1. **Send summaries, not raw streams.** The device on the bus summarizes its own readings, for example the mean and variance of acceleration over a 3-second window, and sends only that summary. This has to be done with care, because filtering too much hurts accuracy and means collecting the data again.
2. **Plan the query before calling the LLM.** Sting-Sense works out the analytical task from the user's question, pulls the matching slice of data, and picks a representation for it, such as summaries, counts or named places. Only then does it call the model.

The system has three tiers.

<div style="text-align: center;">
    <img src="/assets/sting-sense/three-tier-architecture.png" width="80%" alt="Sting-Sense three-tier architecture: an edge tier for sensing and on-device processing, a cloud tier for ingestion, storage and queries, and an LLM query engine that answers natural-language questions from query-aware summaries" />
    <em><br>Fig. 3. <b>Three tiers:</b> the edge reduces data volume on the device, the cloud stores and clusters the summaries, and the LLM query engine turns them into answers.</em>
</div>

**Edge tier: from raw signals to summaries.** The hardware needs to sample the accelerometer at 20 Hz or more and GPS at 1 Hz or more. It also needs to compute statistics on the device, connect over a low-power network, and run on battery for long stretches. At 20 Hz, raw accelerometer data comes to about 39.5 MB per day, plus 11.9 MB of GPS data. Sending all of it would drain batteries and run up cellular costs.

Instead, the device groups readings into fixed windows. In each window, it computes the acceleration magnitude $\sqrt{x^2 + y^2 + z^2}$ and sends the mean, the variance and the p1, p10, p90 and p99 percentiles for each axis. The mean and variance capture routine driving, and the percentiles capture outliers. Harsh braking and acceleration play out over several seconds,<sup>5</sup> so windowed statistics still capture them.

**Cloud tier: from summaries to driving profiles.** The summaries land in object storage, organized by vehicle and timestamp, and are queried with serverless SQL. Readings with poor GPS fixes are filtered out before any analysis that depends on location.

The harder job is connecting a question like *"Where is driving aggressive?"* to the right subset of the data. Sting-Sense does this by clustering the data ahead of time. Each window gets two features:

- **Extreme event magnitude**, the norm of the 99th-percentile acceleration across axes: $\sqrt{x_{p99}^2 + y_{p99}^2 + z_{p99}^2}$. It captures sudden maneuvers such as sharp turns and harsh braking.
- **Instability score**, the variance of acceleration magnitude. It measures how smooth the motion is.

Both features are normalized to Z-scores, and K-Means groups the windows into $k = 5$ driving profiles: *Calm*, *Moderate*, *Slightly Unstable*, *Aggressive* and *Very Aggressive*. The number five comes from the categories transportation safety officers already use, and an elbow analysis confirmed it.

Clustering helps in two ways. It gives the system and the user a shared vocabulary, because a low-instability cluster can simply be called *Calm*. And the clusters are built once and reused for many queries, much like an index.<sup>6</sup> Building profiles per query would be too slow for interactive use. Sting-Sense builds them offline from historical data and refreshes them on a schedule or when the data drifts. The centroids are versioned, so the same analysis gives the same result.

The same pattern carries over to other domains. A factory might use *Normal Operation*, *Degraded* and *Critical*, and a smart building might use *Peak Load*, *Reduced Load* and *Standby*.

**LLM query engine: from profiles to answers.** Users ask questions such as *"Where is driving most dangerous?"* Sting-Sense handles three steps:

1. **Find the task.** It matches the question to a fixed set of analytical tasks. For example, *idle spots* and *wait duration* both map to dwell-time analysis. This matching is simple, but it is fast and deterministic.
2. **Get the data.** Each task has its own aggregation function over the clustered data. For aggressive driving, it finds the locations with the most *Aggressive* labels, computes their average instability, and maps them to named campus landmarks.
3. **Build the prompt.** It turns the result into a short summary block and puts it into a prompt template for that task. For example:

> **Aggressive Driving Summary** (example)<br>
> Total events: 2,450 · Observation window: 2024-10-21 14:00–15:30 UTC<br>
> Location A: 15 events, instability 0.87 · Location B: 11 events, instability 0.75 · Location C: 8 events, instability 0.81

That context usually takes 50 to 100 tokens instead of tens of thousands. The LLM does the part it is good at, which is writing the answer in plain language, and skips the part it is bad at, which is arithmetic over raw numbers.

Sting-Sense uses Llama 3.1 8B.<sup>7</sup> Questions about all the data use a temperature of 0.7 and a 500-token limit. Explanations of a single event use 0.5 and 150 tokens, to keep them short and factual. Responses are cached under a hash of the prompt, so repeating a question doesn't call the API again.

**Checking the answer.** LLMs can misstate counts, invent street names or describe a calm event in alarming terms. So Sting-Sense checks every response in three ways:

- **Numbers:** every number must match the data in the prompt.
- **Places:** every place name must appear in a provided directory of landmarks.
- **Tone:** the wording must fit the event's driving profile.

Each issue found lowers a confidence score:

$$S = \max(0,\; 100 - 20 \times N_{\text{issues}})$$

Responses scoring 80 or more can go straight to the user. Responses below 60 can be flagged for review or retried with a different prompt.

**Explaining a single event.** Users can also click a single point on the map. For a sudden braking event, for example, Sting-Sense finds the closest landmark (*Library Crosswalk*) and looks at nearby points within 100 meters for local patterns. It then combines the event's driving profile, its location and that local context into one prompt.

### Implementation

Sting-Sense is about 4,000 lines of code: about 1,000 lines of C for the edge firmware, 300 lines of Python and SQL for the cloud pipeline, and 3,000 lines of Python for the query interface.

- **Hardware:** a Nordic nRF9160 System-in-Package on an Actinius Icarus board. It combines an Arm Cortex-M33 processor, an LTE-M/NB-IoT modem with power-saving modes, a GPS receiver and a LIS2DH12 3-axis accelerometer. Comparable modules include the Quectel BG95-M3, u-blox SARA-R5 and Sierra Wireless HL78.
- **Firmware:** Zephyr RTOS. Event-driven work queues and circular buffers keep data collection separate from processing, so no readings are lost when transmission is delayed.
- **Cloud:** a Python bridge forwards data to AWS. Amazon S3 serves as the data lake, and Athena queries it with SQL.

### How well it works

We installed the edge module on a bus in a university fleet, on its busiest route, for 2 hours and 14 minutes. It recorded 2,648 data points (1.06 MB). We wrote five questions a fleet manager might ask, covering aggressive driving, dwell time, counting moderate driving, route efficiency and patterns around one location. We ran each question three times, in random order.

The baseline, **LLM Only**, sends telemetry straight to the same model. The data doesn't fit in one prompt, so LLM Only shortens the JSON keys, splits the data into chunks of about 3,000 tokens, and samples up to 5 chunks spread across the dataset. It extracts observations from each chunk and then combines them into one answer. This chunk-then-combine approach is a common way to handle documents longer than the context window.<sup>8</sup> Costs use Groq's pricing for Llama 3.1 8B: <span>$</span>0.05 per million input tokens and <span>$</span>0.08 per million output tokens.<sup>9</sup>

**Latency.** Sting-Sense answers in under a second, with 95% lower latency than LLM Only. It makes a single API call, while LLM Only makes six (five chunks plus the combining step). The Sting-Sense prompt is also a few hundred tokens instead of tens of thousands.

<div style="text-align: center;">
    <img src="/assets/sting-sense/latency-comparison.png" width="85%" alt="Bar chart of query latency for five questions: Sting-Sense takes 0.21 to 0.25 seconds, while LLM Only takes 4.60 to 6.30 seconds" />
    <em><br>Fig. 4. <b>Latency:</b> Sting-Sense against LLM Only across the five questions. Whiskers show the minimum and maximum over three runs.</em>
</div>

**Tokens and cost.** Sting-Sense prompts stay under 500 tokens. LLM Only uses over 30,000 tokens per question across its six calls. Because cost follows token count, both drop by about 98%.

| Question | Sting-Sense tokens | LLM Only tokens | Reduction |
|---|---|---|---|
| Aggressive driving | 423 | 30,956 | 98.3% |
| Dwell time | 505 | 31,820 | 98.2% |
| Moderate behavior | 384 | 31,323 | 98.5% |
| Route efficiency | 363 | 31,423 | 98.6% |
| Spatial patterns | 406 | 31,135 | 98.4% |

**Answer quality.** Sting-Sense answers name real places and report counts from the whole dataset. Asked about dwell time, it reports *"170.6 minutes near West Campus Housing"* and suggests causes such as traffic or pedestrian congestion. Asked to count moderate driving, it finds all 593 instances.

LLM Only returns raw coordinates and warns in every answer that it saw only part of the data. For the counting question, it reports 27 instances and adds that *"these instances are not representative of the entire dataset."* It also uses words like *chunks* and *sampled*, which expose its sampling to the user.

<div style="text-align: center;">
    <img src="/assets/sting-sense/response-comparison.png" width="95%" alt="Side-by-side answers to three questions: Sting-Sense names places and gives complete counts, while LLM Only gives raw coordinates, partial samples and chunking jargon" />
    <em><br>Fig. 5. <b>Answers side by side:</b> Sting-Sense names places and uses the whole dataset. LLM Only returns coordinates, warns about partial data and talks about chunks.</em>
</div>

The difference comes from splitting the work. Sting-Sense does the statistics before the call, so the model only has to write. LLM Only has to be both analyst and writer working from raw telemetry, and it does both jobs worse.

**Edge aggregation.** The accelerometer sampled at 20 Hz and GPS at 1 Hz. Three-second windows are long enough to capture a whole maneuver. At 30 mph, a bus covers about 40 m in 3 seconds, which is small enough to tie an event to an intersection or road segment.

Sent raw, each 3-second window would be 1,584 bytes: 1,440 from the accelerometer and 144 from GPS. The aggregated packets average 420 bytes, a 73.5% reduction per transmission. Over the full run, a raw system would have sent about 4.00 MB, against 1.06 MB for Sting-Sense. Clustering, route efficiency and anomaly detection all still run on the transmitted statistics.

**Driving profiles.** Most driving falls in the middle, and aggressive driving is a rare tail:

| Profile | Events | Instability | Extreme event |
|---|---|---|---|
| Calm | 186 | 0.09 | 10.32 |
| Moderate | 593 | 0.16 | 10.97 |
| Slightly Unstable | 260 | 0.16 | 11.65 |
| Aggressive | 164 | 0.48 | 13.56 |
| Very Aggressive | 16 | 5.87 | 17.98 |

<div style="text-align: center;">
    <img src="/assets/sting-sense/cluster-separation.png" width="70%" alt="Scatter plot of extreme event magnitude against instability score on a log scale, with points colored by driving profile and black crosses marking cluster centroids" />
    <em><br>Fig. 6. <b>The five profiles in feature space:</b> Calm sits in the bottom left and Very Aggressive is an outlier in the top right. The crosses mark the centroids.</em>
</div>

The profiles separate cleanly, with a silhouette score of 0.616. A score above 0.5 indicates a reasonable structure. The two features work well together: instability measures overall smoothness, and extreme event magnitude measures peak force.

### Limitations

- **One route, one short run.** The evaluation covers one bus route over about two hours.
- **A fixed set of tasks.** Questions map to a fixed set of analytical tasks. A future version could have an LLM propose those tasks from a short description of the domain.
- **GPS error.** Some points land on sidewalks or building fronts even though the bus stayed on its route. Multipath and non-line-of-sight signals can shift positions by several meters in dense areas,<sup>10</sup> which matters when deciding whether an event happened at an intersection or next to it. LIDAR odometry or 3D map matching could correct for this.
- **Rare events.** *Very Aggressive* events are only 1.31% of the data. Sting-Sense still caught them, but one-class classification or synthetic data from GANs could make detection more robust.

### Takeaway

Sting-Sense is an end-to-end system with three parts. An edge module cuts data transmission by 73.5%. A cloud backend groups driving behavior into profiles without labels. A query engine grounds LLM answers in that data. On a campus bus, it reduced latency by 95% and token usage by 98% compared with prompting an LLM on raw data. Doing the statistics before the call, and giving the model a short summary chosen for the question, is what makes LLM analysis of sensor streams practical and affordable.

The code is on [GitHub](https://github.com/kpatherya/sting-sense), and there is a [live demo](https://sting-sense.vercel.app/).

### References

1. Emmanuel Ogundare. Understanding the mediating role of artificial intelligence in urban transportation planning for smart city development and its implications for the United States. International Journal of Innovative Science and Research Technology, 2024.
2. Li Zhu, Fei Richard Yu, Yige Wang, Bin Ning and Tao Tang. Big data analytics in intelligent transportation systems: A survey. IEEE Transactions on Intelligent Transportation Systems, 2018.
3. Florian Endel and Harald Piringer. Data Wrangling: Making data useful again. IFAC-PapersOnLine, 2015.
4. Gil Press. Cleaning Big Data: Most Time-Consuming, Least Enjoyable Data Science Task, Survey Says. Forbes, 2016.
5. Reinier J. Jansen and Simone Wesseling. Harsh braking by truck drivers: A comparison of thresholds and driving contexts using naturalistic driving data. Humanist Conference, 2018.
6. Daniel Kang, John Guibas, Peter Bailis, Tatsunori Hashimoto and Matei Zaharia. Semantic Indexes for Machine Learning-based Queries over Unstructured Data. SIGMOD, 2022.
7. Aaron Grattafiori et al. The Llama 3 Herd of Models. arXiv:2407.21783, 2024.
8. Yushi Bai et al. LongBench: A Bilingual, Multitask Benchmark for Long Context Understanding. ACL, 2024.
9. Groq. On-demand pricing for tokens-as-a-service. https://groq.com/pricing.
10. Malek Karaim, Mohamed Elsheikh and Aboelmagd Noureldin. GNSS error sources. In Multifunctional Operation and Application of GPS, 2018.
