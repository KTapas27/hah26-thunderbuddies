# Evaluation results

30 held-out sentences, 175 words, no personal history (cold start). LLM: none configured.

| Mode   | Keystroke savings (95% CI) | Top-4 accuracy | Taps with / without AI | Latency p50 / p95 | LLM fallback rate |
| ------ | -------------------------- | -------------- | ---------------------- | ----------------- | ----------------- |
| ngram  | **25.1%** (16.9 to 32.4)   | 57.1%          | 301 / 402              | 0.2 / 8.9 ms      | n/a               |
| llm    | not run (no LLM key)       | –              | –                      | –                 | –                 |
| hybrid | not run (no LLM key)       | –              | –                      | –                 | –                 |

Savings by assumed cost of a word that is on no board:

| Mode  | 1 tap | 3 taps (headline) | 5 taps |
| ----- | ----- | ----------------- | ------ |
| ngram | -4.1% | 25.1%             | 33.2%  |

## How to read this

- **Without AI** is the shortest possible path over Cboard's 44 default boards, starting at home, using multi-word tiles such as "I want" and counting folder and back taps. Real users are slower, so the baseline is strict.
- **Off-board words:** 31% of the words are on no default tile (most often "to", "a", "do", "feel", "we", "me"). Each is assumed to cost 3 taps when not predicted, because it has to be typed or added by hand. **The result depends on this assumption**, so the second table varies it. One tap is a lower bound no real user can reach: at that cost the savings show how much comes only from reaching words faster, and a negative value means none.
- **With AI:** a correct top-4 word costs 1 tap. Otherwise the user takes the next step of the shortest path.
- **Latency** is measured in-process on the development machine and excludes the browser network hop. It includes symbol matching and any LLM time-out.
- **LLM fallback rate** is the share of requests where the LLM was too slow or failed and the n-gram answered.

## Limits

- The seed corpus and the test sentences were written by the same author. No sentence is shared, but style is, so expect lower numbers with real users.
- 30 sentences is a small sample; see the confidence interval.
- This is a simulation. No AAC users were involved, and reading four suggestions takes time that taps do not show.
