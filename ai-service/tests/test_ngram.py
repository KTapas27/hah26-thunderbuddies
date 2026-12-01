from ngram import NgramModel, tokenize


def test_tokenize_keeps_contractions_and_drops_punctuation():
    assert tokenize("I don’t want, MORE!") == ["i", "don't", "want", "more"]


def test_trigram_beats_unigram():
    m = NgramModel(["i want water"] * 2 + ["he has tea"] * 9)
    assert m.predict(["i", "want"])[0] == "water"


def test_backs_off_for_unseen_context():
    m = NgramModel(["we want juice"])
    assert m.predict(["zebra", "want"])[0] == "juice"
    assert m.predict(["zebra"])  # unigram backoff still offers something


def test_sentence_start():
    assert NgramModel(["hello there", "hello you", "bye"]).predict([])[0] == "hello"


def test_history_outweighs_seed():
    seed = NgramModel(["i want water"] * 3)
    assert seed.predict(["i", "want"])[0] == "water"
    assert seed.predict(["i", "want"], history_sentences=["I want dinosaurs"])[0] == "dinosaurs"


def test_never_suggests_markers_or_immediate_repeat():
    out = NgramModel.from_seed().predict(["want"], k=1000)
    assert "want" not in out and "</s>" not in out and "<s>" not in out


def test_caregiver_boost_breaks_near_ties():
    m = NgramModel(["i want tea", "i want juice"])
    assert m.predict(["i", "want"], boost={"tea"})[0] == "tea"
    assert m.predict(["i", "want"], boost={"juice"})[0] == "juice"


def test_seed_corpus_size_and_top15():
    m = NgramModel.from_seed()
    assert len(m.vocabulary) > 200
    assert len(m.predict(["i", "want"], 15)) == 15


def test_unseen_conjunction_starts_a_new_clause():
    m = NgramModel(["you need help", "you need rest", "want want want to to to"])
    assert m.predict(["i", "rest", "because"], k=1) == ["you"]
    assert m.predict(["i", "rest", "because", "you"], k=1) == ["need"]


def test_learned_conjunction_keeps_what_followed_it():
    m = NgramModel(["you need help", "you need rest"])
    assert m.predict(["i", "rest", "because"], k=1, history_sentences=["because sore"]) == ["sore"]
