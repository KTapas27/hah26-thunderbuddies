import io
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import main
import photo
from llm import LLMClient


def png(size=(60, 40)):
    buf = io.BytesIO()
    Image.new("RGB", size, "red").save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture
def client(monkeypatch):
    def build(handler=None):
        llm = (LLMClient("http://llm.test/v1", "k", "m", "vision-m", httpx.MockTransport(handler))
               if handler else LLMClient("", "", ""))
        monkeypatch.setattr(main, "llm", llm)
        return TestClient(main.app)

    return build


def vision(data):
    return lambda req: httpx.Response(
        200, json={"choices": [{"message": {"content": json.dumps(data)}}]})


def post(c, data=None, content=None, **kw):
    return c.post("/photo2board", files={"image": ("x.png", content or png(), "image/png")}, data=data, **kw)


def labels(r):
    return [t["label"] for t in r.json()["board"]["tiles"]]


def test_board_has_cboard_shape_starters_and_items(client):
    r = post(client(vision({"board_name": "Cafe menu", "items": ["Pizza", "apple juice", "pizza"]})))
    assert r.status_code == 200 and r.json()["source"] == "vision"
    board = r.json()["board"]
    assert board["name"] == "Cafe menu" and board["id"] and len(board["id"]) < 14
    assert {"isPublic", "hidden", "tiles", "email", "author"} <= set(board)
    assert labels(r) == ["I want", "please", "no", "more", "pizza", "apple juice"]
    ids = [t["id"] for t in board["tiles"]]
    assert len(set(ids)) == len(ids)
    assert all({"id", "label", "image", "backgroundColor"} <= set(t) for t in board["tiles"])


def test_title_wins_and_items_are_capped_at_12(client):
    r = post(client(vision({"board_name": "X", "items": [f"thing{i}" for i in range(30)]})),
             {"title": "Lunch"})
    assert r.json()["board"]["name"] == "Lunch"
    assert len(labels(r)) == 4 + 12


def test_junk_items_are_dropped(client):
    r = post(client(vision({"items": [None, 3, "", "a very long phrase that is not one item", "cup"]})))
    assert labels(r)[4:] == ["cup"]


@pytest.mark.parametrize("handler", [None, lambda r: httpx.Response(500), vision({"items": []})])
def test_fallback_is_a_starter_board(client, handler):
    r = post(client(handler))
    assert r.status_code == 200 and r.json()["source"] == "fallback"
    assert labels(r) == ["I want", "please", "no", "more"]


def test_not_an_image_is_rejected(client):
    assert post(client(), content=b"not an image").status_code == 415


def test_too_large_is_rejected(client, monkeypatch):
    monkeypatch.setattr(photo, "MAX_BYTES", 10)
    assert post(client()).status_code == 413


def test_image_is_shrunk_and_sent_to_the_vision_model(client):
    seen = {}

    def handler(req):
        seen.update(json.loads(req.content))
        return vision({"items": ["cup"]})(req)

    post(client(handler), content=png((3000, 2000)))
    assert seen["model"] == "vision-m"
    url = seen["messages"][0]["content"][1]["image_url"]["url"]
    import base64
    img = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1])))
    assert max(img.size) == photo.MAX_SIDE and img.format == "JPEG"


def test_uploads_stay_in_memory(client):
    from starlette.formparsers import MultiPartParser
    assert MultiPartParser.spool_max_size > photo.MAX_BYTES
