"""Fewest taps on Cboard's boards alone. Same rules as src/components/SpeakEasy/tapEstimate.js."""
import heapq
import json
import re
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
MISSING_WORD_TAPS = 3
_WORD = re.compile(r"[a-z0-9]+(?:'[a-z]+)?")
_EXPAND = {"i'm": ["i", "am"], "don't": ["do", "not"], "can't": ["can", "not"],
           "let's": ["let", "us"], "it's": ["it", "is"]}


def tokenize(text):
    out = []
    for word in _WORD.findall((text or "").lower().replace("’", "'")):
        out += _EXPAND.get(word, [word])
    return out


def tile_tokens(label):
    tokens = tokenize(label)
    return tokens[1:] if len(tokens) > 1 and tokens[0] == "to" else tokens


def load_graph():
    messages = json.loads((SRC / "translations/en-US.json").read_text(encoding="utf-8"))
    boards = json.loads((SRC / "api/boards.json").read_text(encoding="utf-8"))["advanced"]
    graph = {b["id"]: {"phrases": [], "links": []} for b in boards}
    for board in boards:
        for tile in filter(None, board["tiles"]):
            target = tile.get("loadBoard")
            if target:
                if target in graph:
                    graph[board["id"]]["links"].append(target)
                    graph[target]["links"].append(board["id"])  # the back button
                continue
            tokens = tile_tokens(tile.get("label") or messages.get(tile.get("labelKey"), ""))
            if tokens:
                graph[board["id"]]["phrases"].append(tokens)
    return graph


def plan(tokens, pos, board, graph, missing=MISSING_WORD_TAPS):
    """Optimal (total taps, first step). A step is (taps, new position, new board)."""
    heap = [(0, 0, pos, board, None)]
    done, order = set(), 0
    while heap:
        cost, _, p, b, first = heapq.heappop(heap)
        if p == len(tokens):
            return cost, first
        if (p, b) in done:
            continue
        done.add((p, b))

        def push(extra, np, nb):
            nonlocal order
            order += 1
            step = first or ((cost + extra, np, nb) if np > p else None)
            heapq.heappush(heap, (cost + extra, order, np, nb, step))

        for phrase in graph[b]["phrases"]:
            if tokens[p:p + len(phrase)] == phrase:
                push(1, p + len(phrase), b)
        for nb in graph[b]["links"]:
            push(1, p, nb)
        push(missing, p + 1, b)
    raise AssertionError("unreachable: every word has a fallback")


def min_taps(tokens, graph, missing=MISSING_WORD_TAPS, start="root"):
    return plan(tokens, 0, start, graph, missing)[0]


def taps_with_ai(tokens, predictions, graph, missing=MISSING_WORD_TAPS, start="root"):
    """predictions[i] = words offered before word i. Take a correct one, else use the boards."""
    pos, board, taps = 0, start, 0
    while pos < len(tokens):
        if tokens[pos] in predictions[pos]:
            pos, taps = pos + 1, taps + 1
        else:
            _, (cost, pos, board) = plan(tokens, pos, board, graph, missing)
            taps += cost
    return taps
