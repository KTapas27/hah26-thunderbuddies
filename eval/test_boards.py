import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "ai-service")]

from boards import load_graph, min_taps, taps_with_ai, tokenize  # noqa: E402

GRAPH = load_graph()


# Same cases and numbers as tapEstimate.test.js, so both stay in step.
@pytest.mark.parametrize("sentence,taps", [
    ("yes", 1), ("", 0), ("water", 2), ("I want water", 3), ("I am hungry", 2),
    ("zzz", 3), ("yes water", 3), ("I am happy", 3), ("water dad", 5),
])
def test_min_taps_matches_the_browser_counter(sentence, taps):
    assert min_taps(tokenize(sentence), GRAPH) == taps


def test_perfect_predictions_cost_one_tap_per_word():
    words = tokenize("I want water please")
    assert taps_with_ai(words, [[w] for w in words], GRAPH) == 4


@pytest.mark.parametrize("sentence", ["I want water", "water dad", "I am happy to see you", "zzz yes"])
def test_useless_predictions_cost_exactly_the_baseline(sentence):
    words = tokenize(sentence)
    assert taps_with_ai(words, [[] for _ in words], GRAPH) == min_taps(words, GRAPH)


def test_no_leakage_from_seed_corpus():
    seed = {tuple(tokenize(l)) for l in (HERE.parent / "ai-service/data/seed_corpus.txt").read_text().splitlines()}
    sentences = json.loads((HERE / "test_sentences.json").read_text())
    assert len(sentences) == 30 == len(set(sentences))
    assert not [s for s in sentences if tuple(tokenize(s)) in seed]
