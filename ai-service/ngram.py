"""Bigram/trigram next-word model with stupid backoff and personal history."""
import re
from collections import Counter, defaultdict
from pathlib import Path

SEED_PATH = Path(__file__).parent / "data" / "seed_corpus.txt"
BOS, EOS = "<s>", "</s>"
BACKOFF = 0.4
HISTORY_WEIGHT = 5.0
_WORD = re.compile(r"[a-z0-9]+(?:'[a-z]+)?")


def tokenize(text: str) -> list[str]:
    return _WORD.findall(text.lower().replace("’", "'"))


class NgramModel:
    def __init__(self, sentences=()):
        # counts[context tuple][next word] for context lengths 0, 1 and 2
        self.counts: dict[tuple, Counter] = defaultdict(Counter)
        for sentence in sentences:
            self.add(sentence)

    @classmethod
    def from_seed(cls, path=SEED_PATH):
        lines = Path(path).read_text(encoding="utf-8").splitlines()
        return cls(l for l in lines if l.strip() and not l.startswith("#"))

    def add(self, sentence: str):
        words = tokenize(sentence)
        if not words:
            return
        seq = [BOS, BOS, *words, EOS]
        for i in range(2, len(seq)):
            for n in (0, 1, 2):
                self.counts[tuple(seq[i - n:i])][seq[i]] += 1

    @property
    def vocabulary(self):
        return {w for w in self.counts[()] if w != EOS}

    def scores(self, tapped, history: "NgramModel | None" = None, boost=()) -> dict[str, float]:
        """Stupid-backoff score of every candidate next word."""
        words = [BOS, BOS, *tapped]
        sources = [(self, 1.0)] + ([(history, HISTORY_WEIGHT)] if history else [])
        out: dict[str, float] = {}
        for n, penalty in ((2, 1.0), (1, BACKOFF), (0, BACKOFF ** 2)):
            ctx = tuple(words[len(words) - n:]) if n else ()
            merged: Counter = Counter()
            for model, weight in sources:
                for word, count in model.counts.get(ctx, {}).items():
                    merged[word] += count * weight
            total = sum(merged.values())
            for word, count in merged.items():
                if word != EOS:
                    out.setdefault(word, penalty * count / total)
        last = words[-1]
        out.pop(last, None)  # never suggest an immediate repeat
        for word in boost:
            if word in out:
                out[word] += 0.05
        return out

    def predict(self, tapped, k=15, history_sentences=(), boost=()) -> list[str]:
        history = NgramModel(history_sentences) if history_sentences else None
        scored = self.scores(tapped, history, boost)
        return sorted(scored, key=lambda w: (-scored[w], w))[:k]
