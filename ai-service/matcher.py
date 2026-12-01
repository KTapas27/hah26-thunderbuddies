"""Maps words to Cboard symbols: exact, then lemma, then MiniLM cosine similarity."""
import hashlib
import json
import logging
import re
from functools import lru_cache
from pathlib import Path

import numpy as np

from ngram import tokenize

log = logging.getLogger("speakeasy.matcher")
HERE = Path(__file__).parent
SRC = HERE.parent / "src"
PUBLIC = HERE.parent / "public"
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
# Below this a picture would probably mislead the user, so we show text only.
MIN_SIMILARITY = 0.62

# Sentence embeddings place antonyms next to each other ("small" ~ "large" = 0.79).
# A wrong picture is worse than no picture on a communication board, so block them.
ANTONYMS = {frozenset(p) for p in (
    ("small", "large"), ("tired", "awake"), ("easy", "hard"), ("sunny", "cloudy"),
    ("new", "old"), ("question", "answer"), ("wrong", "right"), ("cold", "hot"),
    ("early", "late"), ("slow", "fast"), ("cheap", "expensive"), ("weak", "strong"),
    ("close", "open"), ("win", "lose"), ("first", "last"), ("buy", "sell"),
)}
# Grammar words only ever get their own exact picture.
FUNCTION_WORDS = set(
    "a an the am is are was were be do does did have has i you he she it we they me him her us "
    "them my your our their to of at by for with and or but not very all so if can will would "
    "could should too as from into".split()
)
# Hand-checked: word -> symbol label to use instead of whatever matching would pick.
ALIASES = {
    "mom": "mum", "mommy": "mum", "daddy": "dad", "grandma": "grandmother",
    "grandpa": "grandfather", "big": "large", "small": "little", "tired": "to rest",
    "scared": "afraid", "listen": "to hear", "fries": "chips", "cookie": "biscuits",
    "cookies": "biscuits", "sleep": "to sleep male", "watch": "to watch", "saw": "I saw",
    "story": "to read book", "tv": "to watch TV", "burger": "hamburger", "done": "finish",
    "finished": "finish", "not": "no", "am": "I am", "have": "I have", "wash": "to wash hands", "couch": "sofa", "soda": "drinks",
}
# The nearest symbol shows something else (parking a car, pills, a cold drink, "no class").
TEXT_ONLY = {"park", "tablet", "cold", "class", "cool"}

IRREGULAR = {
    "went": "go", "gone": "go", "ate": "eat", "eaten": "eat", "saw": "see", "seen": "see",
    "fell": "fall", "felt": "feel", "did": "do", "done": "do", "doing": "do", "made": "make",
    "took": "take", "gave": "give", "came": "come", "drank": "drink", "slept": "sleep",
    "ran": "run", "swam": "swim", "children": "child", "feet": "foot", "teeth": "tooth",
    "men": "man", "women": "woman", "people": "person", "better": "good",
}


def normalize(label: str) -> str:
    return " ".join(tokenize(label.replace("_", " ")))


def lemmas(word: str) -> list[str]:
    """Candidate base forms, most likely first. Deliberately small and rule-based."""
    out = [IRREGULAR[word]] if word in IRREGULAR else []
    for suffix, repls in (("ies", ["y"]), ("ing", ["", "e"]), ("ed", ["", "e"]),
                          ("es", ["", "e"]), ("s", [""])):
        if word.endswith(suffix) and len(word) - len(suffix) >= 2:
            stem = word[: -len(suffix)]
            for r in repls:
                out.append(stem + r)
            if suffix in ("ing", "ed") and len(stem) > 2 and stem[-1] == stem[-2]:
                out.append(stem[:-1])
    return out


def load_symbols() -> list[dict]:
    """Board tiles first (they win ties), then Cboard's Mulberry symbol-search index."""
    messages = json.loads((SRC / "translations" / "en-US.json").read_text(encoding="utf-8"))
    symbols = []

    def add(symbol_id, label, image):
        if label and image:
            symbols.append({"symbol_id": symbol_id, "label": label, "image": image})

    for board in json.loads((SRC / "api" / "boards.json").read_text(encoding="utf-8"))["advanced"]:
        for tile in board["tiles"]:
            if tile and not tile.get("loadBoard"):
                add(tile["id"], tile.get("label") or messages.get(tile.get("labelKey")), tile.get("image"))
    for sym in json.loads((SRC / "api" / "mulberry-symbols.json").read_text(encoding="utf-8")):
        add(sym["id"], messages.get(sym["id"]), sym["src"])
    # ARASAAC core-word images that ship with Cboard but are not on every board.
    for path in sorted((PUBLIC / "symbols" / "arasaac").glob("*.*")):
        name = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", path.stem).replace("_", " ")
        add(f"arasaac.{path.stem}", name, f"/symbols/arasaac/{path.name}")
    # Folder tiles last: "food" has a picture even though its tile navigates.
    for board in json.loads((SRC / "api" / "boards.json").read_text(encoding="utf-8"))["advanced"]:
        for tile in board["tiles"]:
            if tile and tile.get("loadBoard"):
                add(tile["id"], tile.get("label") or messages.get(tile.get("labelKey")), tile.get("image"))
    return symbols


class SymbolMatcher:
    def __init__(self, symbols=None, encoder=None):
        self.symbols = load_symbols() if symbols is None else symbols
        self.encoder = encoder
        self.embeddings = None
        self.exact: dict[str, int] = {}
        for i, s in enumerate(self.symbols):
            key = normalize(s["label"])
            # A letter of the alphabet is not a picture of the word "I" or "a".
            if key and not s["symbol_id"].startswith("symbol.alphabet"):
                self.exact.setdefault(key, i)
        # "to eat", "want, to" and "sleep , to" all answer to the bare verb.
        for i, s in enumerate(self.symbols):
            words = normalize(s["label"]).split()
            if len(words) == 2 and "to" in (words[0], words[1]):
                self.exact.setdefault(words[1] if words[0] == "to" else words[0], i)
        self.match = lru_cache(maxsize=4096)(self._match)

    # ---- embeddings -------------------------------------------------------
    def load_embeddings(self, cache=HERE / "symbol_index.npy"):
        """Load or build the embedding index. Any failure leaves lexical matching working."""
        try:
            if self.encoder is None:
                from sentence_transformers import SentenceTransformer
                try:  # no network round trips when the model is already downloaded
                    self.encoder = SentenceTransformer(MODEL_NAME, local_files_only=True)
                except Exception:
                    self.encoder = SentenceTransformer(MODEL_NAME)
            labels = [normalize(s["label"]) for s in self.symbols]
            digest = hashlib.sha256("\n".join([MODEL_NAME, *labels]).encode()).hexdigest()
            meta = cache.with_suffix(".meta.json")
            if cache.exists() and meta.exists() and json.loads(meta.read_text())["digest"] == digest:
                embeddings = np.load(cache)
            else:
                embeddings = self._encode(labels)
                np.save(cache, embeddings)
                meta.write_text(json.dumps({"digest": digest, "model": MODEL_NAME}))
            self.embeddings = embeddings
            self.match.cache_clear()
            log.info("symbol index ready: %d symbols", len(self.symbols))
        except Exception as exc:  # offline, missing package, unwritable disk...
            log.warning("embeddings unavailable, lexical matching only: %s", exc)

    def warm(self, words):
        """Match known words up front so /predict never waits for the encoder."""
        for word in words:
            self.match(word)

    def _encode(self, texts):
        return np.asarray(
            self.encoder.encode(list(texts), normalize_embeddings=True), dtype=np.float32
        )

    # ---- matching ---------------------------------------------------------
    def _match(self, text: str) -> dict:
        """Always returns {word, symbol_id, image, label, method}; image may be empty."""
        key = normalize(text)
        label = "I" if key == "i" else text
        idx, method = None, "none"
        if key not in TEXT_ONLY:
            idx, method = self._lexical(key)
            if idx is None:
                idx, method = self._semantic(key), "embedding"
        if idx is None:
            return {"word": text, "symbol_id": None, "image": "", "label": label, "method": "none"}
        s = self.symbols[idx]
        # The label is the predicted word, never the symbol's own name: the user
        # must see and speak exactly what was predicted.
        return {"word": text, "symbol_id": s["symbol_id"], "image": s["image"],
                "label": label, "method": method}

    def match_phrase(self, text: str) -> dict:
        """Like match(), but a phrase may borrow the picture of its last content word."""
        result = self.match(text)
        words = normalize(text).split()
        if result["image"] or len(words) < 2:
            return result
        if "not" in words:  # the picture of the opposite would be worse than none
            return result
        for word in reversed(words):
            part = self.match(word)
            if part["image"] and word not in FUNCTION_WORDS:
                return {**part, "word": text, "label": text}
        return result

    def _lexical(self, key):
        alias = normalize(ALIASES.get(key, ""))
        for candidate, method in ((alias, "alias"), (key, "exact")):
            if candidate in self.exact:
                return self.exact[candidate], method
        for lemma in lemmas(key):
            if lemma in self.exact and lemma not in TEXT_ONLY:
                return self.exact[lemma], "lemma"
        return None, "none"

    def _semantic(self, key):
        if not key or key in FUNCTION_WORDS or self.embeddings is None:
            return None
        sims = self.embeddings @ self._encode([key])[0]
        for i in sims.argsort()[::-1][:10]:
            if sims[i] < MIN_SIMILARITY:
                return None
            label = normalize(self.symbols[i]["label"])
            if len(label) > 1 and frozenset((key, label)) not in ANTONYMS:
                return int(i)
        return None
