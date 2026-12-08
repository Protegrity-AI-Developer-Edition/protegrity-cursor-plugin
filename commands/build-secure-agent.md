---
name: build-secure-agent
description: Scaffold a Protegrity-secured AI agent with 6 protection gates wired in by default.
---

# Build Secure Agent

Scaffold a complete secure agent project into the user's workspace with Protegrity data protection wired through all 6 gates (INPUT, RETRIEVAL, REASONING, TOOL, OUTPUT, AUDIT).

---

## Step 1: Ask the user to pick a domain

Present these 4 options:

1. **Secure Chatbot** — general-purpose, protects common PII (name, email, phone, SSN, credit card, account number)
2. **Healthcare** — protects patient identifiers (name, SSN, medical record number, date of birth, phone)
3. **Banking** — protects financial identifiers (name, account number, credit card, SSN, routing number)
4. **Custom** — user provides their PRD, architecture diagram, or requirements; discuss before scaffolding

If the user picks **Custom (option 4)**: ask them to share their requirements document, architecture diagram, or describe what entities they need to protect, and what should be tokenized vs redacted. Discuss until aligned, then scaffold with a tailored config.

For options 1-3: go to Step 1b.

---

## Step 1b: Ask how the agent should sign in to Protegrity

Ask the user:

1. **SSO** — sign in once with Google or GitHub in the browser (`pty auth login`). No email, password or API key goes in `.env`.
2. **API keys** — use the Developer Edition email, password and API key in `.env`.

Remember the answer as the **auth method** (`sso` or `api-key`). The generated Python code is the same for both, because the SDK works out which credentials to use. Only these parts differ: `.env`, `requirements.txt`, the README setup steps, the run steps in Step 4, and the tokenization check in Step 5b-2.

---

## Step 2: Scaffold the project

Create a `secure-agent/` directory in the user's workspace root with the structure below. Generate ALL files — do not skip any.

### Target structure

```
secure-agent/
  main/
    __init__.py
    config.py
    agent.py
  services/
    __init__.py
    endpoints.py
    audit/
      __init__.py
      logger.py
    guardrails/
      __init__.py
      classify.py
      transform.py
    protection/
      __init__.py
      constants.py
      protect.py
      unprotect.py
  .env
  requirements.txt
  README.md
```

---

## Step 3: File contents

### `main/__init__.py`

Empty file.

### `main/config.py`

```python
"""Domain configuration for the secure agent."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class AgentConfig:
    name: str = "<DOMAIN_NAME>"
    system_prompt: str = "<SYSTEM_PROMPT>"
    policy_user: str = "superuser"
    protected_entities: set[str] = field(
        default_factory=lambda: {<PROTECTED_ENTITIES>}
    )
    tokenize_entities: set[str] = field(
        default_factory=lambda: {<TOKENIZE_ENTITIES>}
    )
    score_threshold: float = 0.6
    audit_log: Path = field(default_factory=lambda: Path(".protegrity-logs/<DOMAIN_NAME>-audit.jsonl"))
```

**Fill in placeholders based on selected domain:**

| Domain | `<DOMAIN_NAME>` | `<SYSTEM_PROMPT>` | `<PROTECTED_ENTITIES>` | `<TOKENIZE_ENTITIES>` |
|--------|-----------------|-------------------|------------------------|----------------------|
| Secure Chatbot | `secure` | `You are a helpful assistant. Never repeat raw personal data.` | `"PERSON", "EMAIL_ADDRESS", "PHONE_NUMBER", "SOCIAL_SECURITY_ID", "CREDIT_CARD", "ACCOUNT_NUMBER"` | `"ACCOUNT_NUMBER", "SOCIAL_SECURITY_ID", "CREDIT_CARD"` |
| Healthcare | `healthcare` | `You are a healthcare assistant. Never repeat patient identifiers or medical record numbers.` | `"PERSON", "SOCIAL_SECURITY_ID", "MEDICAL_RECORD_NUMBER", "DATE_OF_BIRTH", "PHONE_NUMBER"` | `"MEDICAL_RECORD_NUMBER", "SOCIAL_SECURITY_ID"` |
| Banking | `banking` | `You are a banking assistant. Never repeat financial identifiers or account numbers.` | `"PERSON", "ACCOUNT_NUMBER", "CREDIT_CARD", "SOCIAL_SECURITY_ID", "ROUTING_NUMBER"` | `"ACCOUNT_NUMBER", "CREDIT_CARD", "SOCIAL_SECURITY_ID"` |

### `main/agent.py`

```python
#!/usr/bin/env python3
"""Secure agent — Protegrity services wired per turn."""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Callable

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from main.config import AgentConfig
from services.audit.logger import AuditLogger
from services.guardrails import classify, transform
from services.protection import protect, unprotect


def _entity_spans(text: str, cfg: AgentConfig) -> list[dict]:
    result = classify.classify_text(text, cfg.score_threshold)
    spans: list[dict] = []
    for entity, hits in (result.get("classifications") or {}).items():
        if entity not in cfg.protected_entities:
            continue
        for hit in hits or []:
            location = hit.get("location") or {}
            start = location.get("start_index", 0)
            end = location.get("end_index", 0)
            if hit.get("score", 0) >= cfg.score_threshold and end > start:
                spans.append({"entity": entity, "start": start, "end": end})
    spans.sort(key=lambda item: item["start"], reverse=True)
    return spans


def sanitize_text(
    text: str,
    cfg: AgentConfig,
    audit: AuditLogger,
    stage: str,
) -> tuple[str, dict[str, dict]]:
    """Classify, redact display PII, tokenize operational IDs."""
    token_map: dict[str, dict] = {}
    safe = text
    for span in _entity_spans(text, cfg):
        raw = text[span["start"] : span["end"]]
        if span["entity"] in cfg.tokenize_entities:
            token = protect.protect_value(raw, cfg.policy_user, span["entity"])
            placeholder = f"<{token}>"
            token_map[placeholder] = {"entity": span["entity"], "token": token}
            audit.protect(stage, span["entity"])
        else:
            placeholder = transform.redact_label(span["entity"])
            audit.redact(stage, span["entity"])
        safe = safe[: span["start"]] + placeholder + safe[span["end"] :]
    return safe, token_map


def call_tool_with_real_value(
    placeholder: str,
    token_map: dict[str, dict],
    cfg: AgentConfig,
    audit: AuditLogger,
    tool_fn: Callable[[str], dict],
) -> dict:
    """Unprotect only inside the trusted tool boundary."""
    meta = token_map[placeholder]
    real = unprotect.unprotect_value(meta["token"], cfg.policy_user, meta["entity"])
    audit.unprotect("tool", meta["entity"])
    return tool_fn(real)


def sanitize_model_reply(
    reply: str,
    token_map: dict[str, dict],
    cfg: AgentConfig,
    audit: AuditLogger,
) -> str:
    safe = reply
    for span in _entity_spans(reply, cfg):
        safe = safe[: span["start"]] + transform.redact_label(span["entity"]) + safe[span["end"] :]
        audit.redact("output", span["entity"])
    for placeholder in token_map:
        safe = safe.replace(placeholder, "[REDACTED]")
    return safe


def handle_turn(
    user_message: str,
    retrieved_docs: list[str],
    cfg: AgentConfig,
    model_fn: Callable[[str, dict[str, dict]], str],
) -> tuple[str, dict[str, dict]]:
    audit = AuditLogger(cfg.audit_log, domain=cfg.name)

    safe_msg, token_map = sanitize_text(user_message, cfg, audit, "input")
    safe_docs = [
        sanitize_text(doc, cfg, audit, "retrieval")[0] for doc in retrieved_docs
    ]

    prompt = (
        f"{cfg.system_prompt}\n\n"
        f"Message: {safe_msg}\n"
        f"Context: {' '.join(safe_docs) or '(none)'}\n"
    )
    draft = model_fn(prompt, token_map)
    reply = sanitize_model_reply(draft, token_map, cfg, audit)
    return reply, token_map


CONFIG = AgentConfig()


def demo_model(prompt: str, token_map: dict[str, dict]) -> str:
    return "I've processed your request. Here's the information you asked for."


if __name__ == "__main__":
    message = "Hi, I'm John Smith (john.smith@example.test). Can you help me?"
    retrieval = ["Customer record for John Smith, account active."]

    print("=" * 60)
    print(f"INPUT (raw):       {message}")

    audit = AuditLogger(CONFIG.audit_log, domain=CONFIG.name)
    safe_msg, _ = sanitize_text(message, CONFIG, audit, "input")
    print(f"INPUT (sanitized): {safe_msg}")

    reply, token_map = handle_turn(message, retrieval, CONFIG, demo_model)

    print(f"\nOUTPUT: {reply}")
    print(f"\nTokens created: {len(token_map)}")
    for placeholder, meta in token_map.items():
        print(f"  {meta['entity']} -> {placeholder}")
    print(f"\nAudit log: {CONFIG.audit_log}")
    print("=" * 60)
```

### `services/__init__.py`

Empty file.

### `services/endpoints.py`

```python
"""Load service URLs from .env file."""
from __future__ import annotations

import os
from pathlib import Path

_ENV_LOADED = False


def _load_env() -> None:
    """Read .env from project root into os.environ (simple key=value parser)."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    _ENV_LOADED = True

    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.is_file():
        return
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        if "=" not in line:
            continue
        key, _, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if not os.environ.get(key):
            os.environ[key] = value


def get_urls() -> dict[str, str]:
    """Return Discovery URLs from .env or defaults."""
    _load_env()
    return {
        "classify": os.environ.get(
            "CLASSIFY_URL",
            "http://localhost:8580/pty/data-discovery/v2/classify/text",
        ),
        "transform": os.environ.get(
            "TRANSFORM_URL",
            "http://localhost:8580/pty/data-discovery/v2/transform/label",
        ),
    }
```

### `services/audit/__init__.py`

Empty file.

### `services/audit/logger.py`

```python
"""Structured JSONL audit — metadata only, never raw sensitive values."""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


@dataclass
class AuditLogger:
    log_path: Path
    domain: str = "generic"

    def write(self, operation: str, stage: str, **detail: Any) -> None:
        self.log_path.parent.mkdir(parents=True, exist_ok=True)
        entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "domain": self.domain,
            "operation": operation,
            "stage": stage,
            **detail,
        }
        with self.log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(entry) + "\n")

    def protect(self, stage: str, entity: str) -> None:
        self.write("protect", stage, entity=entity)

    def redact(self, stage: str, entity: str) -> None:
        self.write("redact", stage, entity=entity)

    def unprotect(self, stage: str, entity: str) -> None:
        self.write("unprotect", stage, entity=entity)
```

### `services/guardrails/__init__.py`

Empty file.

### `services/guardrails/classify.py`

```python
"""Discovery classify — returns entity hits with span locations."""
from __future__ import annotations

import requests

from services.endpoints import get_urls


def classify_text(text: str, score_threshold: float = 0.6) -> dict:
    url = get_urls()["classify"]
    response = requests.post(
        url,
        headers={"Content-Type": "text/plain; charset=utf-8"},
        data=text.encode("utf-8"),
        params={"score_threshold": score_threshold},
        timeout=30,
    )
    response.raise_for_status()
    return response.json()
```

### `services/guardrails/transform.py`

```python
"""Discovery transform/label — redact display-only PII."""
from __future__ import annotations

import requests

from services.endpoints import get_urls


def redact_label(entity: str) -> str:
    """Simple bracket label used when we redact locally by span."""
    return f"[{entity}]"


def redact_text(text: str) -> str:
    """Call Discovery transform/label API to get fully redacted text."""
    url = get_urls()["transform"]
    response = requests.post(
        url,
        headers={"Content-Type": "text/plain; charset=utf-8"},
        data=text.encode("utf-8"),
        timeout=30,
    )
    response.raise_for_status()
    data = response.json()
    return data.get("transform", {}).get("text", text)
```

### `services/protection/__init__.py`

Empty file.

### `services/protection/constants.py`

```python
"""Discovery entity label -> appython data element (DE policy)."""
from __future__ import annotations

ENTITY_TO_DATA_ELEMENT: dict[str, str] = {
    "PERSON": "name",
    "EMAIL_ADDRESS": "email",
    "PHONE_NUMBER": "phone",
    "SOCIAL_SECURITY_ID": "ssn",
    "CREDIT_CARD": "ccn",
    "IBAN": "iban",
    "ACCOUNT_NUMBER": "string",
    "MEDICAL_RECORD_NUMBER": "string",
    "ROUTING_NUMBER": "number",
    "DATE_OF_BIRTH": "datetime",
}
```

### `services/protection/protect.py`

```python
"""Structured protect via appython — value + data element type."""
from __future__ import annotations

from appython import Protector

from services.endpoints import _load_env
from services.protection.constants import ENTITY_TO_DATA_ELEMENT

_sessions: dict[str, object] = {}


def get_session(policy_user: str):
    _load_env()
    if policy_user not in _sessions:
        _sessions[policy_user] = Protector().create_session(policy_user)
    return _sessions[policy_user]


def protect_value(value: str, policy_user: str, entity: str) -> str:
    data_element = ENTITY_TO_DATA_ELEMENT.get(entity, "name")
    tokens, _ = get_session(policy_user).protect([value], data_element)
    return str(tokens[0])
```

### `services/protection/unprotect.py`

```python
"""Structured unprotect via appython — tool-only detokenization."""
from __future__ import annotations

from services.protection.constants import ENTITY_TO_DATA_ELEMENT
from services.protection.protect import get_session


def unprotect_value(token: str, policy_user: str, entity: str) -> str:
    data_element = ENTITY_TO_DATA_ELEMENT.get(entity, "name")
    values, _ = get_session(policy_user).unprotect([token], data_element)
    return str(values[0])
```

### `.env`

**Auth method `api-key`:**

```ini
# Protegrity credentials (appython — cloud protect/unprotect)
DEV_EDITION_EMAIL=
DEV_EDITION_PASSWORD=
DEV_EDITION_API_KEY=

# Discovery (local Docker)
CLASSIFY_URL=http://localhost:8580/pty/data-discovery/v2/classify/text
TRANSFORM_URL=http://localhost:8580/pty/data-discovery/v2/transform/label
```

**Auth method `sso`:** the same file, without the three `DEV_EDITION_*` lines. The sign-in is saved by `pty auth login` in `~/.protegrity/credentials.json`, not in `.env`.

```ini
# Protegrity sign-in: none here. Run `pty auth login` (see README).

# Discovery (local Docker)
CLASSIFY_URL=http://localhost:8580/pty/data-discovery/v2/classify/text
TRANSFORM_URL=http://localhost:8580/pty/data-discovery/v2/transform/label
```

### `requirements.txt`

**Auth method `api-key`:**

```
protegrity-ai-developer-python
requests
```

**Auth method `sso`:** use this SDK build (it includes the `pty auth login` sign-in). It is installed from TestPyPI for now, with all other packages still coming from PyPI.

```
--extra-index-url https://test.pypi.org/simple/
protegrity-ai-developer-python
requests
```

### `README.md`

Generate a README with:
- Project title matching the domain (e.g., "Secure Chatbot", "Healthcare Agent", "Banking Agent")
- Layout tree
- Prerequisites (Docker for the Discovery service, Python 3.11+)
- Setup steps for the chosen auth method: `api-key` is fill `.env`, then `pip install -r requirements.txt`; `sso` is `pip install -r requirements.txt`, set the two endpoint variables, then `pty auth login` (the same steps as in Step 4)
- Run command (`python3 main/agent.py`)
- Brief explanation of the 6 protection gates

---

## Step 4: After scaffolding

Tell the user what was scaffolded. Say what the config is **set up to** protect (for example "configured to redact claimant name and tokenize policy number"). Do not say the agent **does** protect these entities. That is only confirmed by the sanity check in Step 5.

Then tell the user how to run it, using the steps for the auth method chosen in Step 1b.

**Auth method `api-key`:**

1. Fill in `.env` with your Protegrity credentials (`DEV_EDITION_EMAIL`, `DEV_EDITION_PASSWORD`, `DEV_EDITION_API_KEY`)
2. Start the Discovery service from the plugin root (the **service-recovery** rule describes the full procedure, including creating the shared `protegrity-network`):
   - `docker compose -f services/data-discovery/docker-compose.yml up -d --wait`
3. Install dependencies: `pip install -r requirements.txt`
4. Run: `python3 main/agent.py`

**Auth method `sso`:**

1. Install dependencies: `pip install -r requirements.txt`
2. Set the Protegrity endpoints, in the same terminal you will use for the next steps:
   - `export PTY_DE_PORTAL_URL=https://account-test.developer-edition.protegrity.com`
   - `export DEV_EDITION_HOST=api-test.developer-edition.protegrity.com`
3. Sign in: `pty auth login` (on a remote machine or container use `pty auth login --no-browser`, open the link on any device and paste the code). Check it with `pty auth status`.
4. Start the Discovery service (same command as in the `api-key` steps above)
5. Run: `python3 main/agent.py`

Make the last line of your message this question, with nothing after it:

> Want me to run a quick sanity check on this?

If the user says no, stop. If the user says yes, do Step 5.

---

## Step 5: Sanity check (only if the user said yes)

The goal is to show the user what the generated agent actually does, per entity, before they rely on the config. Do not edit any generated file during this step (for the `sso` auth method, creating `secure-agent/.venv` in 5b-2 is the only addition). If something fails, report it and let the user decide what to do.

### 5a. Start the services

Resolve the plugin root and start the services as the **service-recovery** rule describes: Docker prerequisites, the shared network, then `data-discovery`. If the service cannot be started, report "Sanity check not completed: <reason>" and stop. Do not claim any result you did not get.

### 5b. Static check: data element mapping

For every entity in `tokenize_entities`, check that it has an entry in `ENTITY_TO_DATA_ELEMENT` (`services/protection/constants.py`). If it does not, report it. Without an entry, `protect_value` falls back to the `name` data element, which is wrong for that entity.

### 5b-2. Tokenization check (only if credentials are set)

- **Auth method `api-key`:** check whether `DEV_EDITION_EMAIL`, `DEV_EDITION_PASSWORD` and `DEV_EDITION_API_KEY` in `secure-agent/.env` are non-empty. Check only whether each one is set. Never print, log or quote the values.
- **Auth method `sso`:** the SDK already on the machine may be the API-key build, which has no `pty auth login`. So first create a virtual environment at `secure-agent/.venv` and run `pip install -r requirements.txt` in it. Run every Python command and `pty` command in the rest of Step 5 from that environment. If the install fails, report "Sanity check not completed: could not install requirements.txt (<reason>)" and stop. Then run `pty auth status` (with `PTY_DE_PORTAL_URL` and `DEV_EDITION_HOST` set as in Step 4). The user counts as signed in when it reports `Auth mode: sso`. Do not print or quote the API key line. If it says "Not signed in", sign the user in yourself:
  1. Start `pty auth login` (without `--no-browser`) in a **background terminal** (the shell tool with `block_until_ms` set to 0), from the `.venv`, with its output going to a temporary file. It listens on a local port and the browser sends the sign-in back to it, so the user pastes nothing. It waits up to 5 minutes. Do not wait for it and do not poll it.
  2. Read the output file once. In your next chat message, tell the user what to do and include the full sign-in link ("If it does not open, visit this link") as a clickable link. The user cannot see tool output, so a link that only appears in a command's output does not count, and "I'll get the link" or "I started the sign-in" without the link does not count. Use this wording, with the real link filled in:

     > **Sign in to Protegrity to continue.**
     > 1. Open this link: <full sign-in link>
     > 2. Sign in with Google or GitHub.
     > 3. When the page says you are signed in, you can come back here. Nothing needs to be pasted. I'm carrying on with the other checks in the meantime.
  3. Do not run the tokenization check yet. Carry on with 5c (it needs no sign-in) while the user signs in. After 5c, run `pty auth status` once. If it reports `Auth mode: sso`, run the tokenization check now and show its result with the others. If it is still "Not signed in", tell the user the sign-in is not finished, give the link again, and ask them to reply "done" once they have signed in. Then check `pty auth status` once more. While you wait, do not show any results, not even partial ones such as "Results so far". Keep the results from 5b and 5c to yourself and show them only in the single report in 5d, after tokenization has been tested or skipped.
  4. Remove the temporary output file afterwards. Never print the API key or refresh token.
  If the output says the browser can't reach this machine (a remote machine or container), or the user says the page shows a code instead of finishing, run `pty auth login --no-browser` instead. Run it with its input coming from a named pipe, because it waits for a pasted code. Show the link, ask the user to paste the code, and write it to the pipe.
  If the sign-in times out or fails, report tokenization as not tested. Do not report it as failed.

- **Credentials set:** for each entity in `tokenize_entities`, call the generated `protect_value` once with a synthetic sample value, then `unprotect_value` on the token and confirm it returns the original. Report **ok** or **failed** with the error text (for example "The data element could not be found in the policy"). A failure means the data element in `constants.py` is not valid for that entity. If the call fails with a connection error, retry once before reporting it.
- **Credentials not set:** skip this check and say tokenization was not tested.

### 5c. Detection and redaction check

1. Write one short sentence that contains one clear, synthetic example of **every** entity in `protected_entities` (fake names, `*.example.test` domains, made-up numbers).
2. Run it from the `secure-agent/` folder through the generated agent's input gate: import `CONFIG` and `sanitize_text` from `main.agent`, and use an `AuditLogger` that writes to a temporary file, not the project's audit log. Use a copy of the config with `tokenize_entities` emptied, so this step needs no credentials. Tokenization is checked separately in 5b-2.
3. For each entity, compare the input and output. Entities in `tokenize_entities` are reported as **detected** (the sample value is gone from the output) because in real use they are tokenized, not redacted. All other entities are reported as **redacted**:
   - The sample value is gone from the output: **redacted** (or **detected** for a tokenized entity).
   - The sample value is still in the output: **not detected by Discovery**. Say which label Discovery returned for that value, if any (for example, an IBAN may come back as `BANK_ACCOUNT`).
4. If an entity has no label in Discovery at all, say so: "no matching Discovery entity".

### 5d. Report

Write the report once, at the very end, when every check in Step 5 is finished (including tokenization, or its "not tested" line). Never post partial results earlier.

Use one line per item, in this form, and add nothing else:

```
Sanity check for secure-agent/ (<domain>)

- PERSON: redacted
- IBAN: not detected by Discovery (returned as BANK_ACCOUNT)
- SOCIAL_SECURITY_ID: detected, tokenization ok (ssn)
- POLICY_NUMBER: no matching Discovery entity, not protected
- POLICY_NUMBER data element: no mapping, would be tokenized as `name`
- MEDICAL_RECORD_NUMBER: tokenization failed (The data element could not be found in the policy)
```

Add one last line:
- If credentials were not set: `Not tested: tokenization (credentials not set in .env).` For the `sso` auth method use `Not tested: tokenization (not signed in with pty auth login).`
- If credentials were set and 5b-2 ran: no "Not tested" line.

Do not use compliance wording. Do not add recommendations unless the user asks.

---

## Rules

- **Only run Step 5 if the user says yes.** Never start Docker services for the sanity check without that answer.
- **Never claim protection that was not checked.** Before the sanity check, say "configured to". After it, report only what the check showed.
- **Do NOT skip any file.** Generate every file in the structure, including all `__init__.py` files.
- **Do NOT hardcode credentials.** With the `api-key` auth method, the `.env` file must have empty values for credentials. With the `sso` auth method, the `.env` file has no credential lines at all.
- **Always ask for the auth method (Step 1b)** before scaffolding. Do not pick one for the user.
- **Do NOT use realistic PII in examples.** Use synthetic data only (`*.example.test` domains, fake names).
- **Do NOT modify the services/ layer per domain.** Only `main/config.py` changes between domains.
- **Do NOT omit any protection gate.** All 6 must be present in `agent.py` even if the demo doesn't exercise all of them.
- **Sandbox permissions.** If the user runs the agent and gets connection errors to localhost:8580, remind them to start the Discovery service first.
