---
name: data-protection
description: Discover PII in files, redact or mask sensitive values, protect data with reversible tokenization, and unprotect tokens back to original values — all through one unified skill.
---

# Data Protection

Use this skill when the user wants to find, remove, or tokenize sensitive data in files. This is the single entry point for four capabilities that chain together:

1. **Discover** — classify text/files to find PII entities (names, emails, SSNs, etc.)
2. **Redact** — permanently remove or mask detected sensitive values
3. **Protect** — replace sensitive values with reversible tokens (tokenization)
4. **Unprotect** — restore tokenized values back to originals

**Trigger phrases:** "find PII", "classify", "sensitive data", "scan for PII", "redact", "mask", "hide sensitive", "remove PII", "protect", "tokenize", "unprotect", "detokenize", "restore token", "what sensitive data is in this file".

---

## Prerequisites

| Capability | Requires |
|---|---|
| Discover + Redact | Docker running, Discovery API on `localhost:8580` |
| Protect + Unprotect | Protegrity MCP server (see the Protegrity MCP Tools rule for how to find it) — agent handles authorization automatically |

**No SDK, environment variables, or credentials** are needed on the user's machine for protect/unprotect. The MCP server handles authentication. Do not look for `DEV_EDITION_EMAIL`, `DEV_EDITION_PASSWORD`, `DEV_EDITION_API_KEY`, or any `.env` file.

**MCP Authorization:** If the Protegrity MCP server shows `serverStatus: "needsAuth"` or a protect/unprotect call fails with an auth error, call `mcp_auth` for the server (via `CallMcpTool` on the Protegrity MCP server, tool `mcp_auth`, empty arguments). This presents an authorization button to the user — they click it, complete OAuth, and then retry the original operation. Do not tell the user to manually go to Settings.

---

## Plugin root (required for CLI tools)

The classify and transform CLIs live **inside the plugin**, not in the user's workspace.

**Before running any CLI tool:**

1. **Resolve the plugin root.** Use Glob or Shell to search `~/.cursor/plugins/` (any subfolder: local, installed, cache) and the workspace for a directory containing `tools/src/classify/run.js`. Do not assume a fixed path.
2. **Set `working_directory`** on the Shell tool to the resolved plugin root.
3. **Pass absolute paths** for `--file` and `--output` (paths to the user's data files).

**Example:**

```bash
node tools/src/classify/run.js --file /home/user/project/data/report.txt
```

Shell `working_directory`: *(resolved plugin root)*

---

## Agent rules

1. **Tools first, always.** Use the plugin CLI tools for discover/redact and the MCP server for protect/unprotect. Never call APIs directly with `curl`, `fetch`, Python scripts, or ad-hoc code.

2. **Sandbox permissions required.** The classify and transform tools connect to `localhost:8580`. The Cursor sandbox blocks localhost. **Always** run with `required_permissions: ["all"]`. If you get `fetch failed`, re-run with permissions — do not tell the user the service is down.

3. **Files for bulk discover/redact; inline for single values.** For full-file scanning and redaction, accept a file path. But for quick single-value operations, handle them inline:
   - **Inline discover:** User says "check this text for PII" with a short string — write it to a temp file (`/tmp/inline-<timestamp>.txt`), run classify, report findings.
   - **Inline protect:** User says "protect email john@example.com" — call `protect` MCP tool directly with the value and inferred `data_element`. No file needed.
   - **Inline unprotect:** User says "unprotect xK9mR2pQ" — call `unprotect` MCP tool directly. Ask for `data_element` if not obvious from context.

4. **No file and no inline value? Ask.**
   > What would you like me to do? You can:
   > - Provide a file path to scan for PII (any supported format)
   > - Give me a value to protect (e.g., "protect email john@example.com")
   > - Give me a token to unprotect (e.g., "unprotect email xK9mR2pQ")

5. **Classify before transform.** Always run discover and show the report before offering redact or protect. Never transform without the user seeing what was detected first.

6. **Protection is MCP-only.** The only way to protect/unprotect is through `CallMcpTool` on the Protegrity MCP server. Do not write scripts, import SDKs, or read `.env` files. Exception: if >5000 values need protection, offer the Python SDK path (only after user explicitly agrees and provides credentials).

7. **No compliance claims.** Do not say the file is GDPR/HIPAA/CCPA compliant or non-compliant. Report detected entities only.

8. **Ask one question at a time.** After showing the classify report:
   - First: "Redact or protect?"
   - Then: "Same file or new file?"

9. **Same-file warning.** If the user chooses to overwrite, warn:
   > This will overwrite your original file permanently. Are you sure?

   Default to a new file (`<name>.redacted<ext>` or `<name>.protected<ext>`) unless confirmed.

10. **Stay in the workflow.** Do not jump to unrelated commands. If a tool fails, report the error and follow error handling guidance.

---

## Capability 1: Discover

Classify a file to identify sensitive entities.

**Tool:** `node tools/src/classify/run.js --file <absolute-path>`

**Supported formats:** `.txt`, `.csv`, `.json`, `.yaml`, `.xml`, `.sql`, `.env`, `.log`, `.conf`, `.ini`, `.cfg`, `.toml`, `.tsv`, `.yml`

**Detected entity types:**
- PERSON, EMAIL_ADDRESS, PHONE_NUMBER
- SOCIAL_SECURITY_ID, CREDIT_CARD_NUMBER
- IP_ADDRESS, ACCOUNT_NUMBER, PASSPORT_NUMBER
- DRIVER_LICENSE_NUMBER, USERNAME, LOCATION
- DATE_OF_BIRTH, MEDICAL_RECORD_NUMBER

**Output:** JSON with detected entities, their types, locations, and counts.

**Report format:** Present as a table showing entity type, detected value (or column for CSVs), and count. Do not show confidence scores, sensitivity levels, or compliance fields.

---

## Capability 2: Redact

Permanently remove or mask sensitive values found by discover.

**Tool:** `node tools/src/transform/run.js --file <absolute-path> --output <output-path>`

**Modes:**
- **Redact** — replaces values with `[REDACTED]` or entity-type labels like `[EMAIL_ADDRESS]`
- **Mask** — partially hides values (e.g., `john@example.com` → `j***@e***.com`)

**Output naming convention:**
- Default: `<name>.redacted<ext>` (e.g., `report.redacted.txt`)
- User can specify `--output` for custom path

**After redaction:** Show a summary of what was redacted (count by entity type) and the output file path.

---

## Capability 3: Protect (Tokenization)

Replace sensitive values with reversible tokens via the Protegrity MCP server.

**Tool:** `CallMcpTool` on the Protegrity MCP server

**MCP tools available:**
- `protect` — tokenize a single value
- `protect_bulk` — tokenize up to 500 values in one call
- `unprotect` — restore a single token
- `unprotect_bulk` — restore up to 500 tokens

**Key parameter: `data_element`**

The `data_element` tells the tokenization engine what type of data it is. Choose based on the entity type:

| Entity type | data_element |
|---|---|
| PERSON / name | `name` |
| EMAIL_ADDRESS | `email` |
| PHONE_NUMBER | `phone` |
| SOCIAL_SECURITY_ID | `ssn` |
| CREDIT_CARD_NUMBER | `credit_card` |
| IP_ADDRESS | `ip_address` |
| ACCOUNT_NUMBER | `account_number` |
| Generic / other | `name` (default) |

**Bulk protection workflow:**
1. Gather all detected values from the classify output
2. Group by `data_element` type
3. Call `protect_bulk` for each group (max 500 per call)
4. Replace values in the file with their tokens
5. Write to output file

**After protection:** Remind the user to note which `data_element` was used for each value — it's required for unprotect.

---

## Capability 4: Unprotect (Detokenization)

Restore tokenized values back to originals. Requires the same `data_element` used during protection.

**Tool:** `CallMcpTool` on the Protegrity MCP server, tool `unprotect` or `unprotect_bulk`

**Requirements:**
- The token(s) to restore
- The `data_element` that was used during protect (must match exactly)

**If the user doesn't know the data_element:** Ask them what type of data the original value was (name, email, SSN, etc.) and map to the correct data_element.

---

## Decision tree

| User says | Capability | Next step |
|---|---|---|
| "Find PII" / "What sensitive data is here?" / "Classify" | Discover | Run classify, show report |
| "Redact" / "Remove PII" / "Mask" / "Hide sensitive data" | Discover → Redact | Classify first, then redact |
| "Protect" / "Tokenize" / "Make it reversible" | Discover → Protect | Classify first, then protect via MCP |
| "Protect email john@example.com" (single value) | Protect (inline) | Call `protect` MCP directly — no file needed |
| "Unprotect" / "Detokenize" / "Restore this token" | Unprotect | Call unprotect MCP tool directly |
| "Check this text for PII: ..." (short inline text) | Discover (inline) | Write to temp file, classify, report |
| "Analyze this file" (vague) | Discover | Classify, show report, ask what to do next |

---

## Inline (single-value) operations

For quick operations without a file, handle directly:

### Inline discover

User: "find PII in: My SSN is 123-45-6789 and email is john@example.test"

1. Write the text to `/tmp/inline-<timestamp>.txt`
2. Run `node tools/src/classify/run.js --file /tmp/inline-<timestamp>.txt`
3. Report what was found (e.g., "Found: 1 SSN, 1 email address")
4. Offer: "Would you like me to redact or protect these values?"

### Inline protect

User: "protect email jane.doe@example.test"

1. Infer `data_element` from context — user said "email" → `data_element: "email"`
2. Call MCP:
   ```
   CallMcpTool server="<Protegrity MCP server id>" tool="protect"
   arguments: { "value": "jane.doe@example.test", "data_element": "email" }
   ```
3. Return the token to the user
4. Remind: "To restore this later, use unprotect with data_element: email"

### Inline unprotect

User: "unprotect email xK9mR2pQ7nL4"

1. Infer `data_element` from context — user said "email" → `data_element: "email"`
2. Call MCP:
   ```
   CallMcpTool server="<Protegrity MCP server id>" tool="unprotect"
   arguments: { "value": "xK9mR2pQ7nL4", "data_element": "email" }
   ```
3. Return the original value

**If the user doesn't specify the data type**, ask:
> What type of data is this? (name, email, phone, ssn, credit_card, ip_address, account_number)

---

## Standard workflow (file-based)

For most requests, follow this sequence:

1. **Receive file** — user provides a path
2. **Validate format** — check extension is supported
3. **Run discover** — `node tools/src/classify/run.js --file <path>`
4. **Present report** — table of entity types and values found
5. **Ask action** — "Would you like to redact (permanent) or protect (reversible tokenization)?"
6. **Ask output** — "Write to a new file or overwrite the original?"
7. **Execute** — run redact tool or protect MCP tool
8. **Confirm** — show what was changed and where the output file is

For **unprotect** requests, skip steps 1-5 and go directly to the MCP `unprotect` tool.

---

## Error handling

| Error | What to tell the user |
|---|---|
| `fetch failed` on classify/redact | Discovery service not running. Follow the **service-recovery** rule to start services. |
| Unsupported file format | List supported formats. Do not offer to convert. |
| MCP auth error on protect/unprotect | Call `mcp_auth` (via `CallMcpTool` on the Protegrity MCP server, tool `mcp_auth`, empty arguments `{}`). This shows the user an authorize button. After they complete OAuth, retry the original protect/unprotect call. |
| `protect_bulk` exceeds 500 values | Split into batches of 500 or fewer. The agent handles this automatically. |
| >5000 values to protect | Offer Python SDK bulk path (requires user to provide credentials). |
| Token unprotect fails | Most likely wrong `data_element`. Ask the user to confirm what type of data the original was. |

---

## Example invocations

### Discover PII in a text file

```bash
node tools/src/classify/run.js --file /home/user/project/logs/app.log
```

### Redact a CSV file

```bash
node tools/src/classify/run.js --file /home/user/data/customers.csv
# After showing report and user confirms redact:
node tools/src/transform/run.js --file /home/user/data/customers.csv --output /home/user/data/customers.redacted.csv
```

### Protect values via MCP

```json
// After classify identifies emails, call MCP:
CallMcpTool server="<Protegrity MCP server id>" tool="protect_bulk"
arguments: {
  "values": ["john@example.test", "jane@example.test"],
  "data_element": "email"
}
```

### Unprotect a token

```json
CallMcpTool server="<Protegrity MCP server id>" tool="unprotect"
arguments: {
  "value": "xK9mR2pQ7nL4",
  "data_element": "email"
}
```

### Full workflow: classify then redact

```bash
# Step 1: Discover
node tools/src/classify/run.js --file /home/user/project/config.env

# Step 2: After user says "redact"
node tools/src/transform/run.js --file /home/user/project/config.env --output /home/user/project/config.redacted.env
```
