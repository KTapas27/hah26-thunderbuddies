"""Hybrid next-word prediction: n-gram candidates, LLM rerank, symbol mapping."""
import os
import time

from llm import LLMError
from ngram import tokenize

MODES = ("ngram", "llm", "hybrid")
TOP = 4
CANDIDATES = 15
BREAKER_FAILURES = 3
BREAKER_SECONDS = 15

PROMPT = (
    "You help a non-speaking person compose a short message on a symbol board. "
    "Sentence so far: '{tapped}'. Context: {time}, board: {board}, last heard: '{caregiver}'. "
    "Candidate words from their history: {candidates}. "
    'Return JSON: {{"next": [4 single words, most likely first]}}. Prefer simple, common words.'
)


class Predictor:
    def __init__(self, ngram, matcher, llm, llm_timeout=None, breaker=True):
        self.ngram, self.matcher, self.llm = ngram, matcher, llm
        self.llm_timeout = llm_timeout or float(os.getenv("LLM_TIMEOUT") or 1.1)
        self.breaker = breaker
        self._failures, self._open_until = 0, 0.0

    async def predict(self, tapped, context=None, user_history=(), mode="hybrid") -> dict:
        start = time.perf_counter()
        context = context or {}
        words = [w for label in tapped for w in tokenize(label)]
        caregiver = context.get("caregiver_text") or ""
        candidates = self.ngram.predict(
            words, CANDIDATES, list(user_history)[-50:], boost=set(tokenize(caregiver))
        )
        # Always report what really produced the words, so a fallback is never
        # mistaken for an LLM answer (the eval relies on this).
        source, chosen = "ngram", candidates[:TOP]
        if mode != "ngram" and self._llm_available():
            try:
                picked = await self._rerank(words, context, candidates if mode == "hybrid" else [])
                # llm mode is the pure ablation, so only hybrid tops up from the n-gram.
                extra = candidates if mode == "hybrid" else []
                chosen = list(dict.fromkeys([*picked, *extra]))[:TOP]
                source = mode
                self._failures = 0
            except LLMError:
                self._record_failure()
        return {
            "predictions": [
                {k: v for k, v in self.matcher.match(w).items() if k != "method"} for w in chosen
            ],
            "source": source,
            "latency_ms": round((time.perf_counter() - start) * 1000, 1),
        }

    async def _rerank(self, words, context, candidates):
        prompt = PROMPT.format(
            tapped=" ".join(words),
            time=context.get("time") or "unknown time",
            board=context.get("board_name") or "home",
            caregiver=context.get("caregiver_text") or "",
            candidates=", ".join(candidates) or "none",
        )
        data = await self.llm.chat_json(prompt, self.llm_timeout)
        raw = data.get("next")
        if not isinstance(raw, list):
            raise LLMError("missing 'next'")
        last = words[-1] if words else None
        picked = []
        for item in raw:
            tokens = tokenize(item) if isinstance(item, str) else []
            # Single words only; a multi-word answer is not a word prediction.
            if len(tokens) == 1 and tokens[0] != last and tokens[0] not in picked:
                picked.append(tokens[0])
        if not picked:
            raise LLMError("no usable words")
        return picked[:TOP]

    # A dead network must not cost the user a full timeout on every tap.
    def _llm_available(self):
        return self.llm.configured and not (self.breaker and time.monotonic() < self._open_until)

    def _record_failure(self):
        self._failures += 1
        if self._failures >= BREAKER_FAILURES:
            self._failures, self._open_until = 0, time.monotonic() + BREAKER_SECONDS
