"""One interface for Gemini and OpenAI, with safe retries."""
import asyncio
import json
import re

import httpx

from app.config import get_settings


class LLMError(RuntimeError):
    def __init__(self, message: str, retryable: bool = False):
        super().__init__(message)
        self.retryable = retryable


def _request(system: str, prompt: str, as_json: bool):
    s = get_settings()
    if not s.llm_configured:
        raise LLMError(
            "No AI provider is configured. Set LLM_PROVIDER and its API key (and OPENAI_MODEL for OpenAI) in backend/.env"
        )
    if s.llm_provider == "gemini":
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        }
        if as_json:
            body["generationConfig"] = {"responseMimeType": "application/json"}
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{s.gemini_model}:generateContent"
        return url, {"x-goog-api-key": s.gemini_api_key}, body
    body = {
        "model": s.openai_model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
    }
    if as_json:
        body["response_format"] = {"type": "json_object"}
    return "https://api.openai.com/v1/chat/completions", {"Authorization": f"Bearer {s.openai_api_key}"}, body


def _text(data: dict) -> str:
    try:
        if get_settings().llm_provider == "gemini":
            parts = data["candidates"][0]["content"]["parts"]
            return "".join(p.get("text", "") for p in parts if not p.get("thought"))
        return data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMError("The AI provider returned no text (it may have blocked the request)") from exc


async def generate(system: str, prompt: str, as_json: bool = False, attempts: int = 4) -> str:
    url, headers, body = _request(system, prompt, as_json)
    async with httpx.AsyncClient(timeout=180) as client:
        for attempt in range(attempts):
            wait = 2 ** (attempt + 1)
            try:
                response = await client.post(url, headers=headers, json=body)
            except httpx.TransportError as exc:
                error = f"Could not reach the AI provider: {exc}"
            else:
                if response.status_code == 200:
                    return _text(response.json())
                error = f"AI provider error {response.status_code}: {response.text[:300]}"
                if response.status_code not in (429, 500, 502, 503, 504):
                    raise LLMError(error)
                retry_after = response.headers.get("retry-after", "")
                if retry_after.isdigit():
                    wait = min(int(retry_after), 60)
            if attempt < attempts - 1:
                await asyncio.sleep(wait)
    raise LLMError(error, retryable=True)


def parse_json(text: str) -> dict:
    text = re.sub(r"^\s*```(?:json)?|```\s*$", "", text.strip())
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise LLMError("The AI returned invalid JSON", retryable=True) from exc
    if not isinstance(data, dict):
        raise LLMError("The AI returned an unexpected format", retryable=True)
    return data


async def generate_json(system: str, prompt: str) -> dict:
    return parse_json(await generate(system, prompt, as_json=True))
