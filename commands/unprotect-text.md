---
name: unprotect-text
description: Unprotect a previously protected file, restoring original PII values using the Protegrity MCP server.
---

# Unprotect Protected File

Restore original data from a previously protected file using the Protegrity MCP server.

This command handles both single values and entire files. For files, the agent reads the protected content, calls `unprotect_bulk` via MCP, and writes the restored file.

---

## Agent rules

1. **MCP only.** All unprotect calls go through `CallMcpTool` on the Protegrity MCP server (see the Protegrity MCP Tools rule for how to find it). Do not use Python scripts, `curl`, environment variables, or direct API calls. **Exception:** if the file exceeds 5000 values, offer the Python SDK path (see size check below).

2. **No credentials on the user's machine.** Do not look for `DEV_EDITION_EMAIL`, `DEV_EDITION_PASSWORD`, `DEV_EDITION_API_KEY`, or any `.env` file. The MCP server handles authentication via OAuth.

3. **Matching data element required.** The `data_element` used for `unprotect` must match the one used during `protect`. If unknown, ask the user.

4. **Only `superuser` sees original values.** Other roles get back the protected token or null. Default to `policy_user: "superuser"` unless the user specifies otherwise.

5. **No retries.** If an `unprotect_bulk` call fails, record the error and move on. Do not retry.

---

## Single value

If the user provides a single token (not a file), just call `unprotect`:

```
CallMcpTool -> server: "<Protegrity MCP server id>"
             -> toolName: "unprotect"
             -> arguments: { "text": "xzrT sqdVc", "data_element": "name" }
```

If the user doesn't say which `data_element` was used, ask them.

---

## File flow

### Step 0 -- Receive file

The user provides a `.protected` file (e.g. `customers.protected.csv`, `report.protected.txt`). If no file is given, ask for one. Supported formats are the same as the analyze command.

### Step 1 -- Detect format and extract tokens

#### Tabular files (`.csv`, `.tsv`)

Protected CSV files have tokens in cells with no entity tags. The column headers are preserved and are the key to determining the `data_element` for each column.

**How to determine columns and data elements:**
1. If the file was protected in the same session, you already know the mapping from the protect step.
2. If not, look at the column names and infer the `data_element` using the same column-name-to-PII mapping from the analyze command (e.g. `name` column -> `name` data element, `email` column -> `email`, `ssn` -> `ssn`, `phone` -> `phone`, `credit_card` -> `ccn`).
3. If you cannot determine the mapping, ask the user which columns to unprotect and what `data_element` each uses.

Collect all non-empty cell values from each protected column. Group by `data_element`. Deduplicate values to minimize MCP calls.

#### Text files (`.txt`, `.json`, `.yaml`, `.xml`, `.sql`, etc.)

Protected text files use entity tags: `[ENTITY_TYPE]token[/ENTITY_TYPE]`. Parse all tagged tokens from the file. Each tag tells you:
- The **token** (text between the opening and closing tags)
- The **entity type** (e.g. `PERSON`, `EMAIL_ADDRESS`, `SOCIAL_SECURITY_ID`)

Map each entity type to a `data_element` using the Discovery-to-data-element mapping in the Protegrity MCP Tools rule. Group tokens by `data_element`.

**Fallback:** If the text file has no entity tags (e.g. it was protected by an external tool or older flow), there is no way to automatically determine the `data_element` for each token. Ask the user which `data_element` was used.

### Step 2 -- Size check

Count the total values to unprotect.

**If total values <= 5000:** Proceed to Step 3. Tell the user how many values you are unprotecting.

**If total values > 5000:** Stop. Tell the user:

> This file has X values to unprotect. That exceeds the limit for MCP-based unprotection (~5000 values). To unprotect files this large, you will need the Protegrity Python SDK installed locally with your API credentials.
>
> Want me to set that up?

If the user says yes:
1. Install the SDK: `pip install protegrity-ai-developer-python`
2. Ask the user for their Protegrity credentials (email, password, API key)
3. Write a Python script that uses the SDK to unprotect values in bulk with those credentials
4. Run the script to produce the unprotected file

This is the **only** scenario where Python scripts, the SDK, and credentials are allowed.

### Step 3 -- Call unprotect_bulk

For each `data_element` group, call the `unprotect_bulk` MCP tool in batches of up to 500 values. Use `policy_user: "superuser"` unless the user specified a different role.

**Rules:**
- Use `unprotect_bulk` (not `unprotect`) for all values, even if there is only one.
- All values in a single `unprotect_bulk` call must share the same `data_element`.
- If a call fails, record the error and move on. Do not retry.

### Step 4 -- Replace tokens with originals

**Tabular files:** Build a map of `token -> original_value` from the `unprotect_bulk` results (per column). Walk each data row and replace matching cell values. If unprotection failed for a value, leave the cell unchanged.

**Text files:** For each `[ENTITY_TYPE]token[/ENTITY_TYPE]` match, replace the entire tagged block (including the tags) with the original value from `unprotect_bulk`. If unprotection failed for a value, leave the tagged block unchanged.

### Step 5 -- Write the unprotected file

Ask the user: write to a **new file** or **overwrite the protected file**?

- New file default: `<name>.unprotected<ext>` (e.g. `customers.unprotected.csv`)
- If overwriting, warn first and wait for confirmation.

### Step 6 -- Confirm

Tell the user:
- Output written to `<output-path>`
- How many values were unprotected (by entity type)
- How many failed (if any)

---

## Common Issues

| Issue | Solution |
|-------|----------|
| MCP server not connected | Go to Cursor Settings > MCP and click "Authorize" on the Protegrity server |
| Returns the token unchanged | Using a `policy_user` other than `superuser`, or wrong `data_element` |
| Returns null | The `text` data element returns null for non-superuser roles |
| Wrong `data_element` | Ask the user which data element was used during protection |
| No entity tags in text file | The file may not have been protected using the tagged format. Ask the user for the data element mapping |
