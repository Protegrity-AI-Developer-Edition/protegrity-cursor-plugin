---
name: analyze-data-sensitivity
description: Analyze a supported file for sensitive data, then redact or protect on user choice.
---

# Analyze Data Sensitivity

**Files only.** This command does not analyze raw text in chat — prompts are handled automatically by hooks (`beforeSubmitPrompt`). The user must provide a **file path** to a supported format.

---

## Plugin root (required for CLI tools)

The classify and redact CLIs live **inside the plugin**, not in the user's workspace. Running `node tools/src/classify/run.js` from the workspace root will fail with `MODULE_NOT_FOUND`.

**Before running any CLI tool:**

1. **Resolve the plugin root.** Use Glob or Shell to search `~/.cursor/plugins/` (any subfolder: local, installed, cache) and the workspace for a directory containing `tools/src/classify/run.js`. Do not assume a fixed path.
2. **Set `working_directory`** on the Shell tool to the resolved plugin root, **or** use the full path to the script in the `node` command.
3. **Pass absolute paths** for `--file` and `--output` (paths to the user's data files in the workspace, not relative to the plugin).

**Example:**

```bash
node tools/src/classify/run.js --file /home/user/project/pranay-context-docs/tests/sample-pii.txt
```

Shell `working_directory`: *(resolved plugin root)*

**Wrong** (runs from workspace root — will fail):

```bash
node tools/src/classify/run.js --file pranay-context-docs/tests/sample-pii.txt
```

---

## Agent rules (stay in the loop)

1. **Tools first, always.** Use the plugin tools under the plugin root (see **Plugin root** above). Never call the Discovery API directly (no `curl`, no ad-hoc Python `requests`, no reinventing endpoints). If a tool exists for the job, use it.

2. **Sandbox permissions required.** The classify and redact tools connect to the Discovery API at `localhost:8580`. The default Cursor sandbox blocks localhost network access. **Always** run these tools with `required_permissions: ["all"]` to disable the sandbox. If you forget and get a `fetch failed` error, do not tell the user the API is down — it is a sandbox restriction. Re-run the same command with `required_permissions: ["all"]`.

3. **Files only.** Accept a file path — via @-reference, drag-drop, typed path, or the currently open file in the workspace. Do not attempt to classify raw text pasted into chat. If the user pastes text instead of a file path, ask them to provide a file path to a supported format.

4. **No file? Ask for one.** If the user runs this command without providing a file, ask:
   > Please provide a file path to analyze. You can @-reference a file, drag-drop it into chat, or type the path. Supported formats: `.txt`, `.csv`, `.json`, `.yaml`, `.xml`, `.sql`, `.env`, `.log`, `.conf`, `.ini`, `.cfg`, `.toml`, `.tsv`, `.yml`.

5. **Validate format before classify.** Check the file extension before calling classify. If unsupported (e.g. `.pdf`, `.docx`, `.xlsx`, `.png`), stop and tell the user:
   > This file format is not supported by the Protegrity Discovery API. The API accepts plain text and CSV content. Provide a supported file and run this command again.

   Do not proactively suggest external converters or offer to convert the file. Wait for the user's instructions — if they ask you to convert it, follow their lead.

6. **No compliance claims.** Do not tell the user the file is compliant or non-compliant with GDPR, HIPAA, CCPA, PCI-DSS, or any regulation. Report detected entities only — what was found and where.

7. **Classify before transform.** Always run classify and show the report before offering redact or protect. Never transform a file without the user seeing what was detected first and confirming the action.

8. **Ask one question at a time.** After the classify report:
   - First ask: **Redact or protect?**
   - Then ask: **Same file or different file?**

   Do not combine both questions into one prompt.

9. **Same-file warning.** If the user chooses **same file**, warn before writing:
   > This will overwrite your original file. The original contents will be permanently replaced. Are you sure?

   Wait for explicit confirmation before proceeding. Default to a **different file** (`<name>.redacted<ext>` or `<name>.protected<ext>`) unless they confirm overwrite.

10. **Same-file execution.** To overwrite the original file, pass `--output <original-path>` to the transform tool. The tool does not have an `--in-place` flag — it always writes to the path specified by `--output` (or defaults to `<name>.redacted<ext>`).

11. **Use the right tool for the action.** Redact → `node tools/src/transform/run.js` (fire-and-forget CLI). Protect → agent-driven flow using the `protect_bulk` MCP tool (see Step 5). Do not manually edit file content to redact or tokenize.

12. **Protection is MCP-only.** The user's machine does not have Protegrity credentials (`DEV_EDITION_EMAIL`, `DEV_EDITION_PASSWORD`, `DEV_EDITION_API_KEY` are not set). There is no SDK, no `.env` file, no Python package installed locally. The **only** way to protect or unprotect data is through the `protect_bulk` MCP tool via `CallMcpTool`. Do not write Python scripts, Node.js scripts, shell scripts, or any code that attempts to call the Protegrity API directly. Do not import `appython`, do not use `curl`, do not read `.env` files. If it's not `CallMcpTool`, it will not work. **Exception:** if the file exceeds 5000 values to protect, the agent offers the Python SDK path (see Step 5 size check). Only in that case, after the user explicitly agrees, may the agent install the SDK, ask for credentials, and write a Python script.

13. **Stay in the workflow.** Do not jump to unrelated commands, external docs, or sample scripts. If a tool fails, report the error clearly and follow the error handling guidance below — do not improvise a workaround.

14. **Multiple files.** If the user provides more than one file, handle them as follows:
    - **Validate all files first.** Check every file path and extension before classifying any. If any file is unsupported, report it immediately and continue with the supported ones.
    - **Classify all, then report all.** Run the classify tool on each file (you may run them in parallel). Show one report per file, each using the correct template for its format (text or tabular). Use the file name as the heading for each report section.
    - **Ask once.** After showing all reports, ask **one** action question for the batch: "Redact or protect?" Then ask **one** output question: "New files or overwrite originals?" Apply the same choice to all files unless the user specifies otherwise.
    - **Transform all.** Run the transform tool on each file with the chosen settings.
    - **Confirm all.** List every output file and what was redacted in each.
    - **Mixed formats are fine.** A CSV and a `.txt` can be in the same batch — each goes through its own extractor and API mode. The tools handle format differences internally.

---

## Strict output rules

**Do not make up output formats.** The report templates in Step 2 are exact specifications — not suggestions. Follow them precisely.

### What you MUST NOT do

- **Do not add columns** to the report tables. Use only the columns defined in the templates below.
- **Do not show confidence scores, sensitivity levels, or risk ratings.** The classify tool returns these fields — ignore them.
- **Do not mention compliance regulations** (GDPR, HIPAA, CCPA, PCI-DSS, etc.) anywhere in the report or surrounding text.
- **Do not show recommended actions** (redact, mask, tokenize) in the report. The user will choose their action in Step 3.
- **Do not add sections** beyond what the templates specify — no "Summary", no "Recommendations", no "Assessment", no "Analysis".
- **Do not editorialize.** No "This file contains highly sensitive data" or "Immediate action is required." Report facts only.

### Classify tool output — field allowlist

The classify tool returns a JSON object with many fields. Only use these fields for the report:

**For text files:** `entities[].type`, `entities[].text` (the detected value)
**For tabular files:** `entities[].type`, `entities[].column_name`, `entities[].rows_processed`
**For both:** `entity_count`, `entities_found` (for the summary count)

**Ignore these fields entirely — do not surface them to the user:**
`sensitivity_level`, `compliance`, `recommended_action`, `recommended_protection`, `per_entity`, `by_regulation`, `actions_required`, `score`, `providers`, `classifications`, `profile_filter_applied`

---

## Tools

| Tool | CLI | Description |
|------|-----|-------------|
| **Extract** | `tools/src/extract/` (used internally by classify) | Reads a supported file and normalizes it for the Discovery API. Routes `.csv`/`.tsv` to tabular; everything else to text. Throws a clear error on unsupported formats. |
| **Classify** | `node tools/src/classify/run.js --file <path> [--columns col1,col2,...]` | Sends file content to the Discovery API (`/classify/text` or `/classify/tabular`). For CSV/TSV files, optionally pass `--columns` to classify only specific columns. Content is automatically chunked (~9.5 KB per chunk) so large files work without size limits. Returns all detected entity types. No hook profile filtering — returns everything the API finds. |
| **Transform — Redact** | `node tools/src/transform/run.js --file <path> [--output <path>] [--columns col1,col2,...]` | Classifies the file to find entities, then locally replaces PII with entity labels (e.g. `[EMAIL_ADDRESS]`). For CSV/TSV, pass `--columns` to classify only specific columns — the full file is still redacted. Writes output to `<name>.redacted<ext>` by default. Does **not** call the Transform API — redaction is done locally using classify results. |
| **Transform — Protect** | Agent-driven (no CLI) | Uses the classify output + `protect_bulk` MCP tool. The agent reads the file, extracts PII values, calls `protect_bulk` in batches, and writes the protected output. See Step 5 for the full flow. |

### CLI options

| Option | Applies to | Description |
|--------|-----------|-------------|
| `--file <path>` or `-f <path>` | classify, redact | Input file path (required) |
| `--output <path>` or `-o <path>` | redact | Output file path (defaults to `<name>.redacted<ext>`) |
| `--columns col1,col2,...` or `-c col1,col2,...` | classify, redact | CSV/TSV only. Classify only the specified columns. When omitted, the entire CSV is classified. Use this when the CSV has many non-PII columns (e.g. `document`, `text`, `tokens`) that would cause noise or API errors — pass only the columns likely to contain PII. For redact, the column filter applies during classification but the full file is redacted. |
| `--no-progress` | classify, redact | Disable the progress bar. By default, both tools show a progress bar on `stderr` when processing multi-chunk files (files larger than ~9.5 KB). Use `--no-progress` to suppress it (e.g. when capturing JSON output programmatically). |
| `--score-threshold <0.0-1.0>` | classify, redact | Minimum confidence score for entity detection (default: `0.7`). Lower to catch more; raise to reduce false positives. |

### Progress bar

Both the classify and redact tools show a real-time progress bar on `stderr` when the file is split into multiple chunks (i.e. when the file content exceeds ~9.5 KB).

**When it appears:**

- File content is chunked into 2+ pieces (files under 9.5 KB are a single chunk — no progress bar)
- The `--no-progress` flag is **not** set
- The `PROTEGRITY_NO_PROGRESS` environment variable is **not** set to `1`

**What it looks like (in the background terminal):**

```
[protegrity] Classifying [████████████░░░░░░░░] 12/20 chunks
[protegrity] Classification complete
[protegrity] Redacting file...
[protegrity] Redaction complete
```

- In TTY terminals (interactive), the bar updates in-place on one line using `\r`.
- In non-TTY environments (piped output, background shell), each update prints a new line.
- Classify shows chunk-by-chunk progress. Redact shows a "Redacting file..." / "Redaction complete" message (redaction itself is instant — the time is spent in classify).

**Agent execution rules (MUST follow):**

1. **Run classify and redact as fire-and-forget background tasks.** Use `block_until_ms: 0` so the command starts in the background immediately.
2. **Do NOT poll or await the background shell.** Do not use `AwaitShell` to wait for it. Do not set a timer. Do not block your turn. You will receive a **completion notification** automatically when the command finishes — wait for that.
3. **End your turn after starting the command.** Tell the user: "Classifying your file — you can monitor progress in the terminal. I'll report the results once it's done." Then **stop** — do not keep talking or polling.
4. **When the completion notification arrives**, read the terminal output, parse the JSON from `stdout`, and continue to Step 2 (report) or Step 6 (confirm).
5. Do **not** add `--no-progress` unless the user asks for clean JSON output only.
6. The progress bar writes to `stderr` and does not interfere with the JSON output on `stdout`.

### Supported file formats

| Format | Extension(s) | API mode |
|--------|-------------|----------|
| Plain text | `.txt`, `.log`, `.env`, `.conf`, `.ini`, `.cfg`, `.toml` | `/classify/text` |
| Structured data (tabular) | `.csv`, `.tsv` | `/classify/tabular` |
| Structured data (text mode) | `.json`, `.yaml`, `.yml`, `.xml`, `.sql` | `/classify/text` |

**Not supported:** `.pdf`, `.docx`, `.xlsx`, `.xls`, `.ppt`, `.pptx`, `.png`, `.jpg`, `.parquet`, `.avro` — and any other binary format. The Discovery API accepts plain text and CSV content only.

---

## Flow

### Step 0 — Receive file

User provides a file path. If no file is given, ask for one (rule 3). If the extension is unsupported, give the format error (rule 4). Do not proceed until you have a valid, supported file path.

### Step 1 — Classify

**Fire-and-forget.** Run the classify command with `block_until_ms: 0`. Set `working_directory` to the plugin root (see **Plugin root** above). Use an **absolute path** for `--file`. Tell the user classification has started and they can watch progress in the terminal. Then **end your turn** — do not poll or await. You will be notified when the command completes.

#### For text files (`.txt`, `.json`, `.yaml`, `.env`, `.xml`, `.sql`, etc.)

Run directly — no column selection needed:

```bash
node tools/src/classify/run.js --file <path>
```

#### For CSV/TSV files — column selection

CSV files may have many columns. Some contain PII (names, emails, SSNs), others contain non-PII data (IDs, timestamps, text blobs, metadata). The `--columns` flag lets you classify only the columns that matter.

**Decision: use `--columns` or not?**

1. **Try without `--columns` first.** Run `node tools/src/classify/run.js --file <path>`. If it succeeds, you're done.

2. **If the tool returns a `502` error**, the CSV likely has columns with large or complex content that the API providers cannot handle. **Do not ask the user for a different file.** Instead:
   - Read the first line (header) of the CSV to see the column names.
   - Identify which columns are likely to contain PII (see the list below).
   - Re-run with `--columns` targeting only those columns.

3. **If the user provides column names**, use them directly.

**How to identify PII columns by name:**

Look for column names that match or resemble any of these patterns (case-insensitive):

| PII category | Common column names |
|--------------|---------------------|
| Person names | `name`, `first_name`, `last_name`, `full_name`, `customer_name`, `employee`, `patient` |
| Email | `email`, `email_address`, `e_mail`, `contact_email` |
| Phone | `phone`, `phone_number`, `mobile`, `tel`, `telephone`, `cell` |
| Address | `address`, `street`, `city`, `state`, `zip`, `zipcode`, `postal`, `location` |
| SSN / National ID | `ssn`, `social_security`, `national_id`, `sin`, `nino`, `tax_id`, `tin` |
| Credit card | `credit_card`, `card_number`, `cc`, `pan`, `payment` |
| Date of birth | `dob`, `date_of_birth`, `birthdate`, `birth_date` |
| Credentials | `password`, `secret`, `token`, `api_key`, `access_key` |
| Username / URL | `username`, `user`, `login`, `url`, `website`, `profile` |
| Driver license | `license`, `driver_license`, `dl_number` |
| Medical | `diagnosis`, `prescription`, `medical_record`, `mrn` |
| Financial | `account`, `account_number`, `routing`, `iban`, `bank` |

**Columns to skip** (these are typically non-PII and may contain large text that breaks the API):

`id`, `uuid`, `document`, `text`, `content`, `body`, `description`, `notes`, `tokens`, `labels`, `prompt`, `metadata`, `created_at`, `updated_at`, `timestamp`, `status`, `type`, `category`, `tags`, `is_active`, `count`, `score`, `len`, `index`

**Example:**

Given a CSV with header: `document,text,tokens,labels,prompt,name,email,phone,address,username,url,job,len`

The agent should identify PII columns (`name`, `email`, `phone`, `address`, `username`, `url`) and skip the rest:

```bash
node tools/src/classify/run.js --file <path> --columns name,email,phone,address,username,url
```

#### Rules for column selection

- **You may read the first line (header) of a CSV** to identify column names. Do not read or inspect any data rows.
- **Do not ask the user which columns to classify** unless you genuinely cannot determine which ones contain PII. Make the decision yourself using the column name patterns above.
- **When in doubt, include the column.** It's better to classify a non-PII column (it will return no entities) than to miss a PII column.
- **Never tell the user their file is too large or ask for a smaller file.** The tool handles chunking automatically. If classification fails, the problem is column content — solve it with `--columns`.

### Step 2 — Report

Present the results to the user using **exactly** the template below for the file type. Do not modify, extend, or rearrange the templates. Do not add columns, sections, or commentary.

If **no entities** are detected, tell the user: "No sensitive data detected in this file." and stop — do not offer transform.

#### Text files (`.txt`, `.json`, `.yaml`, `.env`, `.xml`, `.sql`, etc.)

Use **exactly** these two columns: `Entity type` and `Detected value`. No other columns.

**Entities detected in `<filename>`:**

| Entity type | Detected value |
|-------------|----------------|
| EMAIL_ADDRESS | `jen.williams@example.test` |
| SOCIAL_SECURITY_ID | `456-78-9012` |
| SOCIAL_SECURITY_ID | `123-45-6789` |
| CREDIT_CARD | `4111-1111-1111-1111` |
| DRIVER_LICENSE | `D1234567` |
| PASSWORD | `TempP@ssw0rd123` |
| PHONE_NUMBER | `555-234-5678` |

...and **4 more** entities detected.

**5 entity type(s)** detected across **11 instance(s)**.

#### Tabular files (`.csv`, `.tsv`)

Use **exactly** these three columns: `Entity type`, `Column`, and `Rows matched`. No other columns.

| Entity type | Column | Rows matched |
|-------------|--------|--------------|
| EMAIL_ADDRESS | `email` | 3 |
| SOCIAL_SECURITY_ID | `ssn` | 3 |
| CREDIT_CARD | `credit_card` | 3 |
| PHONE_NUMBER | `phone` | 3 |
| PERSON | `name` | 3 |

**5 entity type(s)** detected across **5 column(s)**.

#### Truncation rule

- Show **up to 7 rows** in the table.
- If more than 7: show the first 7, then **"...and X more entities detected."**
- Always show the total count summary line at the end.

#### Wrong output — do not do this

The following are examples of **incorrect** output. Do not produce anything like this:

- Adding a `Confidence` or `Score` column
- Adding a `Sensitivity` or `Risk` column
- Adding an "Overall sensitivity: Sensitive" line
- Adding a "Recommended actions" section
- Mentioning GDPR, CCPA, HIPAA, PCI-DSS, or any regulation
- Adding a "Summary" or "Assessment" section above or below the table
- Saying "This file contains highly sensitive data" or similar editorializing

### Step 3 — Ask: action

Ask the user:
> Would you like to **redact** (replace PII with labels) or **protect** (replace PII with tokens)?

### Step 4 — Ask: output

Ask the user:
> Write to a **new file** (`<name>.redacted<ext>` or `<name>.protected<ext>`) or **overwrite the original**?

If they choose overwrite, give the warning (rule 8) and wait for confirmation.

### Step 5 — Transform

#### If user chose Redact

**Fire-and-forget.** Set `working_directory` to the plugin root. Use absolute paths for `--file` and `--output`. Run with `block_until_ms: 0`. Tell the user redaction has started and they can watch progress in the terminal. Then **end your turn** — do not poll or await. You will be notified when the command completes.

```bash
# New file (default)
node tools/src/transform/run.js --file <path>

# Overwrite original
node tools/src/transform/run.js --file <path> --output <same-path>
```

#### If user chose Protect

Protect is agent-driven. You already have the classify output from Step 1. Use it together with the `protect_bulk` MCP tool to tokenize PII values and write the protected file.

##### 5a. Parse the classify output

You already have the classify JSON from Step 1. Use these fields:

- **Text files:** `entities[].type`, `entities[].location.start_index`, `entities[].location.end_index`
- **Tabular files:** `entities[].type`, `entities[].column_name`

##### 5b. Read the file and extract PII values

**Text files:** Read the file content. For each entity, extract the substring using `start_index` and `end_index`. Group the extracted values by `data_element` (map `entities[].type` to `data_element` using the Discovery-to-data-element mapping in the Protegrity MCP Tools rule).

**Tabular (CSV/TSV) files:** Read the file. Parse all rows. For each PII column identified by the classify output, collect all non-empty cell values. Group by `data_element` based on the entity type detected in that column. Deduplicate values within each group to minimize MCP calls.

##### 5c. Call protect_bulk

For each `data_element` group, call the `protect_bulk` MCP tool in batches of up to 500 values. Use `policy_user: "superuser"` unless the user specified a different role.

**Rules:**
- Use `protect_bulk` (not `protect`) for all values, even if there is only one.
- All values in a single `protect_bulk` call must share the same `data_element`.
- If a call fails, record the error and move on. Do not retry.
- If a call returns partial errors (some values protected, some with error codes), keep the successful tokens and record the failures.

##### 5d. Replace values with tokens

**Text files:** Replace from end-to-start (highest `start_index` first) so earlier indices remain valid. For each entity, replace the substring at `[start_index, end_index)` with `[ENTITY_TYPE]token[/ENTITY_TYPE]`, where `ENTITY_TYPE` is the Discovery entity type (e.g. `PERSON`, `EMAIL_ADDRESS`, `SOCIAL_SECURITY_ID`). This makes every token self-describing so the file can be unprotected later without needing to know the original mapping.

Example: `John Smith` at positions 10-20 with entity type `PERSON` and token `xzrT sqdVc` becomes `[PERSON]xzrT sqdVc[/PERSON]`.

If protection failed for a value, leave the original text unchanged (no tags).

**Tabular (CSV/TSV) files:** Build a map of `original_value -> token` from the `protect_bulk` results (per column). Walk each data row and replace matching cell values with their tokens. Do **not** add entity tags in CSV cells -- the column headers already identify the data type. If protection failed for a value, leave the cell unchanged.

##### 5e. Write the protected file

Write the result to the output path. Default filename: `<name>.protected<ext>`. If the user chose to overwrite, write to the original path (they already confirmed in Step 4).

##### Size check (between 5b and 5c)

After extracting all PII values, count the total. Then decide:

**If total values <= 5000:** Proceed to 5c. Tell the user how many values you are protecting and how many MCP calls it will take. Process all batches sequentially.

**If total values > 5000:** Stop. Do not call `protect_bulk`. Tell the user:

> This file has X values to protect. That exceeds the limit for MCP-based protection (~5000 values). To protect files this large, you will need the Protegrity Python SDK installed locally with your API credentials.
>
> Want me to set that up?

If the user says yes:
1. Install the SDK: `pip install protegrity-ai-developer-python`
2. Ask the user for their Protegrity credentials (email, password, API key)
3. Write a Python script that uses the SDK to protect values in bulk with those credentials
4. Run the script to produce the protected file

This is the **only** scenario where Python scripts, the SDK, and credentials are allowed.

### Step 6 — Confirm

Tell the user:
- Output written to `<output-path>`
- What was redacted/protected (entity types and count)

```
file path → validate format → classify (tool) → report → ask action → ask output → transform (redact: tool / protect: agent + MCP) → confirm
```

---

## Error handling

> **Service may not be running.** If any tool call fails with `fetch failed` or `ECONNREFUSED`, follow the **service-recovery** rule to resolve the plugin root and start services before retrying.

| Error | What the agent should do |
|-------|--------------------------|
| **`fetch failed`** | First retry with `required_permissions: ["all"]` (sandbox blocks localhost). If it still fails, follow the **service-recovery** rule to start services. |
| **No file provided** | Ask the user for a supported file path. List supported formats. |
| **File not found** | Tell the user the file path doesn't exist. Ask them to check the path. |
| **Unsupported format** | Give the format error message (rule 4). List supported formats. Do not suggest converters. |
| **`502` error on CSV** | The API providers cannot handle the column content. **Do not tell the user Docker is down.** Read the CSV header, identify PII columns using the column name patterns in Step 1, and re-run with `--columns`. |
| **API timeout** | Tell the user: "Classification timed out. Try again or check if the Discovery service is healthy." Large files are handled automatically by the classify tool (it chunks content into ~9.5 KB pieces), so timeouts are unlikely to be caused by file size. |
| **No entities detected** | Tell the user: "No sensitive data detected." Suggest lowering `--score-threshold` if they believe PII is present. Do not offer transform. |
| **Transform tool fails** | Report the error message from the tool. Do not attempt manual redaction. |
| **`protect_bulk` MCP call fails** | Record which values failed and continue with the remaining batches. After all batches complete, report the failures to the user. Do not retry failed calls. Do not write a Python script or workaround. |
| **Any other tool error** | Report the exact error message from the tool output. Do not guess the cause — do not assume the API is down. The service is verified by `beforeSubmitPrompt`. |

---

## Prerequisites

- **Node.js 18+** (tools use native `fetch`, `fs`, `path` — no npm dependencies at runtime)
