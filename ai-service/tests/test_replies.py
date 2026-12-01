import json

import httpx
import pytest
from fastapi.testclient import TestClient

import main
from llm import LLMClient


def call(monkeypatch, text, handler=None):
    llm = (LLMClient("http://llm.test/v1", "k", "m", transport=httpx.MockTransport(handler))
           if handler else LLMClient("", "", ""))
    monkeypatch.setattr(main, "llm", llm)
    return TestClient(main.app).post("/reply_suggestions", json={"caregiver_text": text})


def test_llm_replies_are_mapped(monkeypatch):
    reply = {"replies": ["yes", "no", "later", "I want juice"]}
    r = call(monkeypatch, "Do you want juice?", lambda req: httpx.Response(
        200, json={"choices": [{"message": {"content": json.dumps(reply)}}]}))
    assert r.json()["source"] == "llm"
    tiles = r.json()["replies"]
    assert [t["label"] for t in tiles] == reply["replies"]
    assert tiles[3]["image"], "a phrase uses the picture of its key word"


@pytest.mark.parametrize("text,first", [
    ("Do you want juice?", "yes"), ("How are you feeling?", "good"), ("Where does it hurt?", "here"),
    ("Put your coat on", "ok"), ("", "yes"),
])
def test_offline_replies(monkeypatch, text, first):
    r = call(monkeypatch, text)
    assert r.status_code == 200 and r.json()["source"] == "fallback"
    labels = [t["label"] for t in r.json()["replies"]]
    assert len(labels) == 4 and labels[0] == first


def test_short_llm_answer_is_topped_up(monkeypatch):
    r = call(monkeypatch, "Do you want juice?", lambda req: httpx.Response(
        200, json={"choices": [{"message": {"content": '{"replies": ["yes"]}'}}]}))
    labels = [t["label"] for t in r.json()["replies"]]
    assert len(labels) == 4 == len(set(labels)) and labels[0] == "yes"
