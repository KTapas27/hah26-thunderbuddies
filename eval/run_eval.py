"""Simulate users building held-out sentences and measure taps saved.

    ai-service/.venv/bin/python eval/run_eval.py [--delay SECONDS]

Modes that need an LLM run only when ai-service/.env has a key. A mode is never
reported from fallback answers: without a key it is listed as "not run".
"""
import argparse
import asyncio
import json
import random
import sys
import time
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
AI = HERE.parent / "ai-service"
sys.path[:0] = [str(HERE), str(AI)]

from dotenv import load_dotenv  # noqa: E402

load_dotenv(AI / ".env")

import numpy as np  # noqa: E402

from boards import load_graph, min_taps, taps_with_ai, tokenize  # noqa: E402
from llm import LLMClient  # noqa: E402
from matcher import SymbolMatcher  # noqa: E402
from ngram import NgramModel  # noqa: E402
from predictor import Predictor  # noqa: E402

MODES = ("ngram", "llm", "hybrid")
CONTEXT = {"time": "Tuesday 12:30", "board_name": "Cboard Classic Home", "caregiver_text": ""}


async def collect(predictor, sentences, mode, delay):
    """Predictions before every word of every sentence (no user history: a cold start)."""
    rows, latencies, fallbacks = [], [], 0
    for words in sentences:
        per_word = []
        for i in range(len(words)):
            start = time.perf_counter()
            result = await predictor.predict(words[:i], CONTEXT, mode=mode)
            latencies.append((time.perf_counter() - start) * 1000)
            fallbacks += result["source"] != mode
            per_word.append([p["word"] for p in result["predictions"]])
            if delay and mode != "ngram":
                await asyncio.sleep(delay)
        rows.append(per_word)
    return rows, latencies, fallbacks


def savings(pairs):
    with_ai, without = map(sum, zip(*pairs))
    return 100 * (1 - with_ai / without)


def bootstrap_ci(pairs, n=2000):
    rng = random.Random(0)
    values = [savings(rng.choices(pairs, k=len(pairs))) for _ in range(n)]
    return np.percentile(values, [2.5, 97.5])


def score(sentences, rows, latencies, fallbacks, graph):
    hits = [w in p for words, per in zip(sentences, rows) for w, p in zip(words, per)]
    out = {"top4": 100 * np.mean(hits), "p50": np.percentile(latencies, 50),
           "p95": np.percentile(latencies, 95), "fallback": 100 * fallbacks / len(hits),
           "n_words": len(hits)}
    for missing in (1, 3, 5):
        pairs = [(taps_with_ai(w, r, graph, missing), min_taps(w, graph, missing))
                 for w, r in zip(sentences, rows)]
        out[missing] = savings(pairs)
        if missing == 3:
            out["ci"], out["pairs"] = bootstrap_ci(pairs), pairs
    return out


def report(results, sentences, graph, model):
    on_board = {t for b in graph.values() for p in b["phrases"] for t in p}
    words = [w for s in sentences for w in s]
    missing = [w for w in words if w not in on_board]
    off = 100 * len(missing) / len(words)
    examples = ", ".join(f'"{w}"' for w, _ in Counter(missing).most_common(6))
    lines = [
        "# Evaluation results", "",
        f"{len(sentences)} held-out sentences, {len(words)} words, no personal history (cold start). "
        f"LLM: {model or 'none configured'}.", "",
        "| Mode | Keystroke savings (95% CI) | Top-4 accuracy | Taps with / without AI | Latency p50 / p95 | LLM fallback rate |",
        "|---|---|---|---|---|---|",
    ]
    for mode in MODES:
        r = results.get(mode)
        if r is None:
            lines.append(f"| {mode} | not run (no LLM key) | – | – | – | – |")
            continue
        w, wo = map(sum, zip(*r["pairs"]))
        fb = "n/a" if mode == "ngram" else f"{r['fallback']:.0f}%"
        lines.append(f"| {mode} | **{r[3]:.1f}%** ({r['ci'][0]:.1f} to {r['ci'][1]:.1f}) | {r['top4']:.1f}% "
                     f"| {w} / {wo} | {r['p50']:.1f} / {r['p95']:.1f} ms | {fb} |")
    lines += ["", "Savings by assumed cost of a word that is on no board:", "",
              "| Mode | 1 tap | 3 taps (headline) | 5 taps |", "|---|---|---|---|"]
    lines += [f"| {m} | {r[1]:.1f}% | {r[3]:.1f}% | {r[5]:.1f}% |" for m, r in results.items()]
    lines += [
        "", "## How to read this", "",
        "- **Without AI** is the shortest possible path over Cboard's 44 default boards, starting at home, "
        "using multi-word tiles such as \"I want\" and counting folder and back taps. Real users are slower, "
        "so the baseline is strict.",
        f"- **Off-board words:** {off:.0f}% of the words are on no default tile (most often {examples}). "
        "Each is assumed to cost 3 taps when not predicted, because it has to be typed or added by hand. "
        "**The result depends on this assumption**, so the second table varies it. One tap is a lower bound "
        "no real user can reach: at that cost the savings show how much comes only from reaching words faster, "
        "and a negative value means none.",
        "- **With AI:** a correct top-4 word costs 1 tap. Otherwise the user takes the next step of the shortest path.",
        "- **Latency** is measured in-process on the development machine and excludes the browser network hop. "
        "It includes symbol matching and any LLM time-out.",
        "- **LLM fallback rate** is the share of requests where the LLM was too slow or failed and the n-gram answered.",
        "", "## Limits", "",
        "- The seed corpus and the test sentences were written by the same author. No sentence is shared, "
        "but style is, so expect lower numbers with real users.",
        "- 30 sentences is a small sample; see the confidence interval.",
        "- This is a simulation. No AAC users were involved, and reading four suggestions takes time that taps do not show.",
        "",
    ]
    (HERE / "results.md").write_text("\n".join(lines), encoding="utf-8")
    table = "\n".join(lines[2:lines.index("Savings by assumed cost of a word that is on no board:")]).strip()
    readme = HERE.parent / "README.md"
    start, end = "<!-- results:start -->", "<!-- results:end -->"
    text = readme.read_text(encoding="utf-8")
    if start in text and end in text:
        head, tail = text.split(start)[0], text.split(end)[1]
        readme.write_text(f"{head}{start}\n\n{table}\n\n{end}{tail}", encoding="utf-8")


def chart(results):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    plt.rcParams["font.family"] = ["Helvetica", "Arial", "DejaVu Sans"]
    names = {"ngram": "N-gram only", "llm": "LLM only", "hybrid": "Hybrid"}
    fig, ax = plt.subplots(figsize=(10, 5.6), dpi=200)
    fig.patch.set_facecolor("white")
    for x, mode in enumerate(MODES):
        r = results.get(mode)
        if r is None:
            ax.text(x, 2, "not run yet\n(needs an LLM key)", ha="center", va="bottom", color="#6b6a66", fontsize=13)
            continue
        v, (lo, hi) = r[3], r["ci"]
        ax.bar(x, v, width=0.45, color="#2a78d6", zorder=2)
        ax.errorbar(x, v, yerr=[[v - lo], [hi - v]], color="#0b0b0b", capsize=5, lw=1.5, zorder=3)
        ax.text(x + 0.27, v, f"{v:.0f}%", ha="left", va="center", fontsize=20, fontweight="bold", color="#0b0b0b")
    top = max([r["ci"][1] for r in results.values()] + [10])
    ax.set_ylim(min(0, *(r["ci"][0] for r in results.values())), top * 1.15)
    ax.set_xlim(-0.5, 2.6)
    ax.set_xticks(range(3), [names[m] for m in MODES], fontsize=15, color="#0b0b0b")
    ax.yaxis.set_major_formatter(lambda v, _: f"{v:.0f}%")
    ax.tick_params(axis="both", length=0)
    ax.tick_params(axis="y", labelsize=11, labelcolor="#6b6a66")
    ax.grid(axis="y", color="#e5e4e0", lw=0.8, zorder=0)
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.spines["bottom"].set_color("#b5b4af")
    fig.suptitle("Taps saved by mode", x=0.06, y=0.97, ha="left", fontsize=20, fontweight="bold", color="#0b0b0b")
    fig.text(0.06, 0.875, "Simulated, 30 held-out sentences. Bars: keystroke savings. Lines: 95% interval.",
             fontsize=12, color="#52514e")
    fig.subplots_adjust(left=0.08, right=0.98, top=0.83, bottom=0.1)
    fig.savefig(HERE / "ablation.png")


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--delay", type=float, default=0, help="pause between LLM calls (rate limits)")
    args = parser.parse_args()
    sentences = [tokenize(s) for s in json.loads((HERE / "test_sentences.json").read_text())]
    graph, llm = load_graph(), LLMClient()
    matcher = SymbolMatcher()
    matcher.load_embeddings()
    predictor = Predictor(NgramModel.from_seed(), matcher, llm, breaker=False)
    results = {}
    for mode in MODES:
        if mode != "ngram" and not llm.configured:
            print(f"{mode}: not run, no LLM key in ai-service/.env")
            continue
        rows, lat, fb = await collect(predictor, sentences, mode, args.delay)
        if mode != "ngram" and fb == sum(map(len, sentences)):
            print(f"{mode}: not reported, every LLM call failed")
            continue
        results[mode] = score(sentences, rows, lat, fb, graph)
        print(mode, {k: round(float(v), 1) for k, v in results[mode].items() if k not in ("ci", "pairs")})
    report(results, sentences, graph, llm.model if llm.configured else "")
    chart(results)


if __name__ == "__main__":
    asyncio.run(main())
