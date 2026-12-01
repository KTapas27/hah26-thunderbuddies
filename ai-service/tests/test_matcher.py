import numpy as np
import pytest

from matcher import SymbolMatcher, lemmas

SYMS = [
    {"symbol_id": "1", "label": "water", "image": "/w.svg"},
    {"symbol_id": "2", "label": "to eat", "image": "/e.svg"},
    {"symbol_id": "3", "label": "chip", "image": "/c.svg"},
    {"symbol_id": "4", "label": "Water", "image": "/other.svg"},
]


class FakeEncoder:
    """water axis vs everything else; 'beverage' is near water."""

    def encode(self, texts, normalize_embeddings=True):
        table = {"water": (1, 0), "beverage": (0.8, 0.6)}
        return np.array([table.get(t, (0, 1) if t != "nowhere" else (0.1, 0.1)) for t in texts])


@pytest.fixture
def m():
    return SymbolMatcher(SYMS)


def test_exact_is_case_insensitive_and_first_wins(m):
    assert m.match("WATER")["symbol_id"] == "1"


def test_bare_verb_matches_to_form(m):
    assert m.match("eat")["symbol_id"] == "2"


@pytest.mark.parametrize("word,sid", [("eating", "2"), ("ate", "2"), ("chips", "3")])
def test_lemma(m, word, sid):
    r = m.match(word)
    assert r["symbol_id"] == sid and r["method"] == "lemma"


def test_label_is_the_word_itself_not_the_symbol_name(m):
    assert m.match("eating")["label"] == "eating"


def test_unknown_word_has_no_image_instead_of_a_wrong_one(m):
    r = m.match("quantum")
    assert r["image"] == "" and r["symbol_id"] is None and r["label"] == "quantum"


def test_embedding_match_threshold_and_cache(tmp_path):
    m = SymbolMatcher(SYMS[:1], encoder=FakeEncoder())
    cache = tmp_path / "symbol_index.npy"
    m.load_embeddings(cache)
    assert cache.exists()
    r = m.match("beverage")
    assert r["symbol_id"] == "1" and r["method"] == "embedding"
    assert m.match("nowhere")["method"] == "none"


def test_broken_encoder_keeps_lexical_matching(tmp_path):
    class Broken:
        def encode(self, *a, **k):
            raise RuntimeError

    m = SymbolMatcher(SYMS, encoder=Broken())
    m.load_embeddings(tmp_path / "x.npy")
    assert m.embeddings is None and m.match("water")["symbol_id"] == "1"


def test_lemmas():
    assert "swim" in lemmas("swimming") and "make" in lemmas("making") and "berry" in lemmas("berries")


@pytest.mark.parametrize("word", ["water", "food", "help", "happy", "school", "mum", "pizza", "more", "we", "me", "friend", "home"])
def test_core_words_have_pictures_in_real_cboard_data(word):
    assert SymbolMatcher().match(word)["image"].startswith("/symbols/")


@pytest.mark.parametrize("word,image_part", [
    ("saw", "i_saw"), ("watch", "toWatch|watch_"), ("small", "little"), ("scared", "afraid"),
])
def test_ambiguous_words_use_the_hand_checked_picture(word, image_part):
    image = SymbolMatcher().match(word)["image"]
    assert any(part in image for part in image_part.split("|"))


def test_park_is_text_only_because_the_symbol_shows_parking():
    assert SymbolMatcher().match("park")["image"] == ""


class OppositesEncoder:
    """Every text has the same vector, so everything is maximally similar."""

    def encode(self, texts, normalize_embeddings=True):
        return np.array([(1.0, 0.0) for _ in texts])


def test_antonyms_and_function_words_never_match_semantically(tmp_path):
    m = SymbolMatcher([{"symbol_id": "9", "label": "awake", "image": "/a.svg"}], OppositesEncoder())
    m.load_embeddings(tmp_path / "x.npy")
    assert m.match("tired")["method"] == "none"
    assert m.match("with")["method"] == "none"
    assert m.match("woken")["symbol_id"] == "9"
