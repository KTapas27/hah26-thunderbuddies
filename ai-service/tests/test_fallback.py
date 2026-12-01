import asyncio
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

import main
from llm import LLMClient, LLMError, parse_json
from matcher import SymbolMatcher
from ngram import NgramModel
from predictor import Predictor

MATCHER = SymbolMatcher([{"symbol_id": "1", "label": "water", "image": "/w.svg"}])


def make(handler, **kw):
    llm = LLMClient("http://llm.test/v1", "k", "m", transport=httpx.MockTransport(handler))
    return Predictor(NgramModel.from_seed(), MATCHER, llm, **kw)


def reply(content):
    return lambda req: httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def words(result):
    return [p["word"] for p in result["predictions"]]


def run(p, mode="hybrid", tapped=("I want",)):
    return asyncio.run(p.predict(list(tapped), mode=mode))


def test_hybrid_uses_llm_order_then_tops_up_from_ngram():
    r = run(make(reply('```json\n{"next": ["water", "food"]}\n```')))
    assert r["source"] == "hybrid" and words(r)[:2] == ["water", "food"] and len(words(r)) == 4


def test_llm_mode_gets_no_candidates_and_no_topup():
    seen = {}

    def handler(req):
        seen["prompt"] = json.loads(req.content)["messages"][0]["content"]
        return reply('{"next": ["water"]}')(req)

    r = run(make(handler), "llm")
    assert r["source"] == "llm" and words(r) == ["water"]
    assert "history: none" in seen["prompt"]


def test_ngram_mode_never_calls_llm():
    def handler(req):
        raise AssertionError("called")

    r = run(make(handler), "ngram")
    assert r["source"] == "ngram" and len(words(r)) == 4


@pytest.mark.parametrize("handler", [
    lambda req: httpx.Response(500),
    lambda req: httpx.Response(429),
    reply("sorry, no"),
    reply('{"next": "water"}'),
    reply('{"next": []}'),
    reply('{"next": ["two words", 7]}'),
    lambda req: httpx.Response(200, json={"unexpected": True}),
])
@pytest.mark.parametrize("mode", ["hybrid", "llm"])
def test_any_bad_llm_answer_falls_back_to_ngram(handler, mode):
    p = make(handler)
    r = run(p, mode)
    assert r["source"] == "ngram" and words(r) == p.ngram.predict(["i", "want"], 4)


def test_timeout_falls_back_within_budget():
    async def slow(req):
        await asyncio.sleep(5)

    start = time.perf_counter()
    r = run(make(slow))
    assert r["source"] == "ngram" and len(words(r)) == 4
    assert time.perf_counter() - start < 1.2


def test_breaker_stops_calling_after_repeated_failures():
    calls = []

    def handler(req):
        calls.append(1)
        return httpx.Response(500)

    p = make(handler)
    for _ in range(6):
        run(p)
    assert len(calls) == 3


def test_unconfigured_llm_is_ngram():
    p = Predictor(NgramModel.from_seed(), MATCHER, LLMClient("", "", ""))
    assert run(p)["source"] == "ngram"


def test_error_never_leaks_the_key():
    llm = LLMClient("http://llm.test", "SECRETKEY", "m",
                    transport=httpx.MockTransport(lambda r: httpx.Response(401)))
    with pytest.raises(LLMError) as e:
        asyncio.run(llm.chat_json("x", 1))
    assert "SECRETKEY" not in str(e.value) and "llm.test" not in str(e.value)


def test_parse_json_rejects_non_objects():
    with pytest.raises(LLMError):
        parse_json("[1, 2]")


def test_predict_endpoint_shape_and_cors(monkeypatch):
    monkeypatch.setattr(main, "predictor", Predictor(NgramModel.from_seed(), MATCHER, LLMClient("", "", "")))
    client = TestClient(main.app)
    r = client.post("/predict", json={"tapped": ["I want"], "mode": "hybrid"},
                    headers={"Origin": "http://localhost:3000"})
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"
    body = r.json()
    assert set(body) == {"predictions", "source", "latency_ms"}
    assert set(body["predictions"][0]) == {"word", "symbol_id", "image", "label"}
    assert client.post("/predict", json={"mode": "nope"}).status_code == 422
