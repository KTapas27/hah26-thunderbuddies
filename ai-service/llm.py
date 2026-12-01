"""Minimal OpenAI-compatible chat client. Every call has a timeout."""
import asyncio
import json
import os
import re

import httpx


class LLMError(Exception):
    pass


class LLMClient:
    def __init__(self, base_url=None, api_key=None, model=None, vision_model=None, transport=None):
        self.base_url = (base_url if base_url is not None else os.getenv("LLM_BASE_URL", "")).rstrip("/")
        self.api_key = api_key if api_key is not None else os.getenv("LLM_API_KEY", "")
        self.model = model or os.getenv("LLM_MODEL", "")
        self.vision_model = vision_model or os.getenv("VISION_MODEL", "") or self.model
        self.reasoning_effort = os.getenv("LLM_REASONING_EFFORT", "")
        self._client = httpx.AsyncClient(transport=transport)

    @property
    def configured(self):
        return bool(self.base_url and self.api_key and self.model)

    async def chat_json(self, content, timeout: float, vision=False, max_tokens=200) -> dict:
        """One user message in, one parsed JSON object out. Raises LLMError on any failure."""
        if not self.configured:
            raise LLMError("LLM not configured")
        body = {
            "model": self.vision_model if vision else self.model,
            "messages": [{"role": "user", "content": content}],
            "temperature": 0,
            "max_tokens": max_tokens,
        }
        if self.reasoning_effort and not vision:
            body["reasoning_effort"] = self.reasoning_effort
        try:
            resp = await asyncio.wait_for(
                self._client.post(
                    f"{self.base_url}/chat/completions",
                    json=body,
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    timeout=timeout,
                ),
                timeout,
            )
            resp.raise_for_status()
            return parse_json(resp.json()["choices"][0]["message"]["content"])
        except LLMError:
            raise
        except Exception as exc:
            # Type only: exception text can contain the URL or response body.
            raise LLMError(type(exc).__name__) from None


def parse_json(text) -> dict:
    match = re.search(r"\{.*\}", text or "", re.S)  # tolerate ```json fences and chatter
    if not match:
        raise LLMError("no JSON in reply")
    try:
        data = json.loads(match.group())
    except ValueError:
        raise LLMError("bad JSON in reply") from None
    if not isinstance(data, dict):
        raise LLMError("JSON is not an object")
    return data
