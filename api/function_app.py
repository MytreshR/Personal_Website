"""
Azure Function that proxies the portfolio chatbot to the Azure AI Foundry agent.

The browser never touches Azure credentials — this function authenticates with its
own managed identity (DefaultAzureCredential) and forwards only the chat text.
"""

import json
import logging
import os
import time
from collections import defaultdict, deque

import azure.functions as func
from azure.ai.projects import AIProjectClient
from azure.identity import DefaultAzureCredential

app = func.FunctionApp(http_auth_level=func.AuthLevel.ANONYMOUS)

ENDPOINT = os.environ["AI_PROJECT_ENDPOINT"]
AGENT_NAME = os.environ.get("AI_AGENT_NAME", "Chatbot-mytreshwebsite")
AGENT_VERSION = os.environ.get("AI_AGENT_VERSION", "1")

# Origins allowed to call this function. Comma-separated env var overrides the default.
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "ALLOWED_ORIGINS",
        "https://mytreshravi.github.io,http://localhost:8000,http://127.0.0.1:8000",
    ).split(",")
    if o.strip()
]

MAX_CHARS = 1000          # per message
MAX_TURNS = 12            # history the client may send
RATE_LIMIT = 20           # requests ...
RATE_WINDOW = 60          # ... per this many seconds, per IP

# Clients are expensive to build — create once per worker, reuse across requests.
_credential = DefaultAzureCredential()
_project_client = AIProjectClient(endpoint=ENDPOINT, credential=_credential)
_openai_client = _project_client.get_openai_client()

_hits = defaultdict(deque)


def _cors(origin):
    headers = {"Vary": "Origin", "Cache-Control": "no-store"}
    if origin in ALLOWED_ORIGINS:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        headers["Access-Control-Allow-Headers"] = "Content-Type"
        headers["Access-Control-Max-Age"] = "86400"
    return headers


def _json(body, status, origin):
    headers = _cors(origin)
    headers["Content-Type"] = "application/json"
    return func.HttpResponse(json.dumps(body), status_code=status, headers=headers)


def _rate_limited(ip):
    now = time.time()
    q = _hits[ip]
    while q and now - q[0] > RATE_WINDOW:
        q.popleft()
    if len(q) >= RATE_LIMIT:
        return True
    q.append(now)
    return False


def _clean_messages(raw):
    """Keep only well-formed user/assistant turns, trimmed and length-capped."""
    messages = []
    for item in raw[-MAX_TURNS:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = item.get("content")
        if role not in ("user", "assistant") or not isinstance(content, str):
            continue
        content = content.strip()[:MAX_CHARS]
        if content:
            messages.append({"role": role, "content": content})
    return messages


@app.route(route="chat", methods=["POST", "OPTIONS"])
def chat(req: func.HttpRequest) -> func.HttpResponse:
    origin = req.headers.get("Origin", "")

    if req.method == "OPTIONS":
        return func.HttpResponse(status_code=204, headers=_cors(origin))

    if origin and origin not in ALLOWED_ORIGINS:
        return _json({"error": "origin not allowed"}, 403, origin)

    ip = (req.headers.get("X-Forwarded-For", "") or "unknown").split(",")[0].strip()
    if _rate_limited(ip):
        return _json({"error": "too many requests"}, 429, origin)

    try:
        payload = req.get_json()
    except ValueError:
        return _json({"error": "invalid json"}, 400, origin)

    messages = _clean_messages(payload.get("messages") or [])
    if not messages:
        return _json({"error": "no message"}, 400, origin)

    try:
        response = _openai_client.responses.create(
            input=messages,
            extra_body={
                "agent_reference": {
                    "name": AGENT_NAME,
                    "version": AGENT_VERSION,
                    "type": "agent_reference",
                }
            },
        )
    except Exception:
        logging.exception("agent call failed")
        return _json({"error": "agent unavailable"}, 502, origin)

    return _json({"reply": (response.output_text or "").strip()}, 200, origin)
