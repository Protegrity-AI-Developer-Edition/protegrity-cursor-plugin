<div align="center">

<h1>
<img src="assets/logo.svg" alt="Protegrity" width="64" height="64"><br>
Protegrity Data Protection for Cursor
</h1>

<p>
<a href="README.md#overview">Overview</a> &middot;
<a href="README.md#features">Features</a> &middot;
<a href="README.md#install">Install</a> &middot;
<a href="README.md#try-it-in-cursor">Try it</a>
</p>

[![Cursor plugin](https://img.shields.io/badge/built_for-Cursor-172B46?style=flat-square)](https://cursor.com/docs/plugins)
[![Developer Edition](https://img.shields.io/badge/powered_by-Protegrity-009245?style=flat-square)](https://developer.docs.protegrity.com/docs/)
[![License: MIT](https://img.shields.io/badge/license-MIT-52647C?style=flat-square)](LICENSE)

<img src="assets/readme-overview.gif" alt="Illustrative demo: a hook blocks a prompt containing a test card number and suggests redaction; browser-authorized Protegrity MCP protects an email; a healthcare AI workflow gets a tailored project with protection gates; a large CSV is analysed locally for PII; a branded closing reads Proven protection, built for AI." width="80%">

</div>

## Overview

Protegrity brings **data discovery, data protection, and protection-aware AI development** into Cursor.
Describe what you need in chat. For example, find patient identifiers, prepare customer data for a vendor, or build a protected AI workflow.

One plugin connects the steps, from understanding your data to deciding how it should be handled.

| Discover | Protect | Build |
|---|---|---|
| **Know what's sensitive.** Find PII in supported files with local Protegrity Data Discovery and review the findings. | **Choose what gets shared.** Redact values or tokenize them through browser-authorized Protegrity MCP. Restore reversible values. | **Start with protection in place.** Generate healthcare, banking, or custom AI projects with PII checks, SDK protection, risk checks, and audit logging. Each project includes six protection gates. |

### Beyond a single scan

- **Between prompts and edits:** Configurable hooks check selected PII categories as you work.

> **Your data. Your decisions.** Review findings and apply protection on your terms.

## Why this matters

AI workflows move data between files, prompts, tools and third-party systems. Data can travel further than intended. Examples include patient identifiers in a CSV, customer details in a support log, and account numbers in test data.

**The goal isn't to stop using data. It's to stop exposing more than the task needs.**

- **Reduce avoidable exposure.** Find sensitive values before preparing data for an AI workflow or vendor handoff.
- **Preserve utility, limit disclosure.** Redact what isn't needed, and tokenize values that need recovery.
- **Spend less time rebuilding protection.** Bring discovery and protection into the development
  workflow instead of assembling a different solution for every project.

## Features

**Six building blocks. One connected workflow.**

<table width="100%">
<tr>
<td width="33%" valign="top">
<sub>IN THE MOMENT</sub>
<h3>Hooks</h3>
<p>Check prompt PII. Scan edited files. Summarize findings.</p>
<p><strong>Detect. Flag. Review.</strong></p>
<a href="README.md#hooks-in-action">Explore hooks &rarr;</a>
</td>
<td width="33%" valign="top">
<sub>ON YOUR COMMAND</sub>
<h3>Commands</h3>
<p>Analyze. Restore. Build AI projects.</p>
<p><strong>Focused workflows.</strong></p>
<a href="README.md#commands-in-action">Explore commands &rarr;</a>
</td>
<td width="33%" valign="top">
<sub>FROM INTENT TO ACTION</sub>
<h3>Skills</h3>
<p>Discover. Redact. Protect. Restore.</p>
<p><strong>Guided execution.</strong></p>
<a href="README.md#skills-in-action">Explore skills &rarr;</a>
</td>
</tr>
<tr>
<td width="33%" valign="top">
<sub>A SECOND SET OF EYES</sub>
<h3>Agents</h3>
<p>Review PII exposure. Audit AI safeguards. Get cited findings.</p>
<p><strong>Evidence-led review.</strong></p>
<a href="README.md#agents-in-action">Explore agents &rarr;</a>
</td>
<td width="33%" valign="top">
<sub>CONNECTED TO PROTEGRITY</sub>
<h3>MCP</h3>
<p>Sign in via browser. Protect single values. Process in batches.</p>
<p><strong>Protect. Restore.</strong></p>
<a href="README.md#mcp-in-action">Explore MCP &rarr;</a>
</td>
<td width="33%" valign="top">
<sub>THE SHARED PLAYBOOK</sub>
<h3>Rules</h3>
<p>Guide data handling. Standardize reviews. Recover services.</p>
<p><strong>Consistent guidance.</strong></p>
<a href="README.md#rules-in-action">Explore rules &rarr;</a>
</td>
</tr>
</table>

## Hooks in action

<details open>
<summary><strong>Explore the three hooks and their examples</strong></summary>

**Before you send. After you edit. When you finish.**

| Hook | What it does | Example |
|---|---|---|
| [`beforeSubmitPrompt`](hooks/scripts/beforeSubmitPrompt.js) | Blocks detected PII and suggests a sanitized prompt. | **You type:** "Review this payment. Card: `4111-1111-1111-1111`"<br><br>**Submission blocked. Suggested prompt:**<br>"Review this payment. Card: `[CREDIT_CARD]`"<br><br>You review and resubmit. |
| [`afterFileEdit`](hooks/scripts/afterFileEdit.js) | Scans inserted text and logs findings without changing the file. | **Cursor adds a test card number to a CSV.**<br><br>The hook flags `CREDIT_CARD` and records the file and category.<br><br>The edit stays intact. Nothing is automatically redacted. |
| [`sessionEnd`](hooks/scripts/sessionEnd.js) | Summarizes the session's logged detections. | **During the session:** one prompt detection and one CSV edit detection.<br><br>**Audit summary:** 2 findings &middot; 1 affected file &middot; `CREDIT_CARD`.<br><br>No new scan. This is only a record of what was detected. |

*Illustrative examples with `CREDIT_CARD` enabled and Data Discovery running.*

> [!NOTE]
> Checks follow the active profile's categories and file types and inspect up to 10,000 JavaScript string units.
> If prompt scanning fails or Discovery is unavailable, the prompt hook logs the error and allows submission.

[Hook registration](hooks/hooks.json) &middot; [Profiles and detection categories](hooks/pii-hook-config.json)

</details>

## Commands in action

<details open>
<summary><strong>Explore commands and sample prompts</strong></summary>

**A direct route from request to result.**

| Command | What it does | Example |
|---|---|---|
| [`/analyze-data-sensitivity`](commands/analyze-data-sensitivity.md) | Finds PII in supported files, then offers redaction or protection. | **You ask:**<br>`/analyze-data-sensitivity @patient-records.csv`<br><br>**You get:** detected entities and columns to review.<br><br>Choose redaction or protection, then where to save the result. |
| [`/unprotect-text`](commands/unprotect-text.md) | Restores reversible tokens using the original data element. | **You ask:**<br>`/unprotect-text @customers.protected.csv`<br>"Restore the email column using the email data element into a new file."<br><br>**You get:** a restored file through Protegrity MCP, with any failed values reported. |
| [`/build-secure-agent`](commands/build-secure-agent.md) | Generates a domain-specific AI project with six protection gates. | **You ask:**<br>`/build-secure-agent`<br>"I'm building an AI workflow for healthcare. Help me protect patient data while it runs."<br><br>**You get:** a project with PII checks, SDK protection, risk monitoring and audit logging. First confirm the domain and sign-in method. |

*Illustrative filenames. Use fictional sample data to try these workflows.*

> [!NOTE]
> Analysis needs Data Discovery.
> Normal protection and recovery use browser-authorized MCP; workflows above 5,000 values offer a separate
> local SDK path with your approval. Generated projects require their own setup and validation.

</details>

## Skills in action

<details open>
<summary><strong>Explore skills and guided workflows</strong></summary>

**Describe the outcome. The skill supplies the workflow.**

| Skill | What it does | Example |
|---|---|---|
| [Data protection](skills/data-protection/SKILL.md) | Connects PII discovery, redaction, masking, tokenization and recovery. | **You ask:**<br>"Find PII in @customer-sample.csv. Show me the findings, then help me create a protected copy for a vendor."<br><br>**You get:** findings to review, a choice of protection and a separate output file. |

*Use natural-language requests with fictional sample files; no slash command is required.*

</details>

## Agents in action

<details open>
<summary><strong>Meet the reviewers and see example requests</strong></summary>

**A focused reviewer for the question you're asking.**

| Agent | What it does | Example |
|---|---|---|
| [Privacy Reviewer](agents/privacy-reviewer.md) | Finds PII exposure in code and data using Discovery and code analysis. | **You ask:**<br>"Use the Privacy Reviewer agent to review @data/ and @src/ for exposed PII."<br><br>**You get:** a chat report tied to reviewed files, distinguishing Discovery detections from code-analysis findings. |
| [Security Auditor](agents/security-auditor.md) | Reviews protection boundaries, guarded model calls, credentials and logging. | **You ask:**<br>"Use the Security Auditor agent to review @src/ for data protection and GenAI safeguards. Don't modify files."<br><br>**You get:** a read-only assessment with cited evidence and a separate list of checks that could not run. |

</details>

## MCP in action

<details open>
<summary><strong>Explore authorization, protection and recovery</strong></summary>

**Protegrity protection, available from your Cursor conversation.**

Complete the browser sign-in when Cursor requests authorization. Standard MCP workflows need no local Python SDK or Protegrity credentials in your workspace.

| Tool | What it does | Example |
|---|---|---|
| `protect` | Protects an individual value using the selected data element. | **You ask:**<br>"Protect alex@example.com using Protegrity MCP with the email data element."<br><br>**You get:** a protected email value with `@example.com` preserved. |
| `unprotect` | Recovers a reversible value using the original data element. | **You ask:**<br>"Unprotect the token returned above using the same email data element."<br><br>**You get:** the original value when the protection method and authorized role allow recovery. |
| `protect_bulk` | Protects up to 500 values sharing one data element per call. | **You ask:**<br>"Protect alex@example.com and sam@example.com together using the email data element."<br><br>**You get:** per-value protection results and any errors. |
| `unprotect_bulk` | Recovers up to 500 values sharing one data element per call. | **You ask:**<br>"Restore both tokens from the previous batch using the same email data element."<br><br>**You get:** per-value recovery results and any failures; irreversible masking cannot be restored. |

> [!NOTE]
> The bundled connection points to a test MCP endpoint. Check the configured service before using real data.
> Selected values are sent to the remote service for protection or recovery.

[Connection configuration](mcp.json) &middot; [Data elements, roles and tool guidance](rules/protegrity-mcp-tools.mdc)

</details>

## Rules in action

<details open>
<summary><strong>Explore the shared playbook and service recovery</strong></summary>

**The shared playbook behind the workflows.**

Rules guide Cursor's execution rather than adding another command to remember.

| Rule | What it guides | Example |
|---|---|---|
| [Data protection standards](rules/data-protection-standards.mdc) | Handling sensitive information in prompts and AI workflows. | **Scenario:** preparing customer data for an AI workflow.<br><br>**Guidance:** consider sensitive-data exposure and appropriate protection while handling the data. |
| [Privacy review checklist](rules/privacy-review-checklist.mdc) | Structuring reviews of data handling and exposure. | **Scenario:** reviewing an AI project's data flow.<br><br>**Guidance:** use the checklist to examine privacy risks and protection boundaries. |
| [MCP tool guidance](rules/protegrity-mcp-tools.mdc) | Mapping entities to data elements and applying batch limits. | **Scenario:** protecting 800 email values.<br><br>**Guidance:** use the `email` data element and split calls into batches of no more than 500. |
| [Command guidance](rules/protegrity-commands.mdc) | Recognizing relevant commands without running them automatically. | **Scenario:** a request matches file sensitivity analysis.<br><br>**Guidance:** consult the relevant command instructions before proceeding. |
| [Service recovery](rules/service-recovery.mdc) | Checking Docker and starting only the services a task needs. | **Scenario:** file scanning cannot reach Data Discovery.<br><br>**Guidance:** check prerequisites, then start Data Discovery and wait until it is healthy. Report recovery failures rather than a successful scan. |

</details>

## Prerequisites

- **Node.js 18+:** To run the plugin's hooks and tools. [Install Node.js](https://nodejs.org/en/download).
- **Docker with Compose v2.30+:** For local Data Discovery. See the [Developer Edition setup guide](https://github.com/Protegrity-AI-Developer-Edition/protegrity-ai-developer-edition#prerequisites) for system requirements and installation.
- **MCP sign-in:** For MCP protect or unprotect. **SSO is recommended** because sign-in is faster and needs no separate registration or API key.

> **Email/password alternative:** Create a separate AI Developer Edition account only if you prefer email and password sign-in; registration generates an API key. Skip this registration step if you use SSO.

> [!NOTE]
> You do not need to install Node.js or Docker first. The agent helps you install any missing software when a feature needs it.

## Install

Copy this prompt into **Cursor's Agent chat** to install the plugin:

```text
Install the Protegrity Data Protection plugin for Cursor.

Repository (SSH):   git@github.com:Protegrity-AI-Developer-Edition/protegrity-cursor-plugin.git
Repository (HTTPS): https://github.com/Protegrity-AI-Developer-Edition/protegrity-cursor-plugin.git

1. Clone the repository into Cursor's local plugins folder, in a directory
   named protegrity-data-protection. Use the SSH URL if I have an SSH key set
   up for GitHub, otherwise use the HTTPS URL:
     macOS / Linux:  ~/.cursor/plugins/local/protegrity-data-protection
     Windows:        %USERPROFILE%\.cursor\plugins\local\protegrity-data-protection
   Create the plugins folder if it does not exist.
2. If that directory already exists, ask whether to back it up and replace it
   or update it with git pull. Do not overwrite it.
3. If the clone fails with one URL, try the other. If both fail, show the errors and stop.
4. Verify that the plugin contains .cursor-plugin/plugin.json, mcp.json, hooks/,
   rules/, commands/, skills/ and agents/.
5. Report the versions of Node.js (18+), Docker with Compose (v2.30+) and
   Python (3.11+, used only by /build-secure-agent). Do not install anything.
   Missing tools are fine; the plugin guides installation when a feature needs them.

When finished, confirm the installation path and tell me to reload Cursor
(Developer: Reload Window). Then give a short welcome: the plugin detects
sensitive data, protects and restores it, and scaffolds secure agents. Suggest:
- Protect email alex@example.com using Protegrity MCP.
- /analyze-data-sensitivity
- /unprotect-text
- /build-secure-agent
```

> [!NOTE]
> Local installation must be allowed by your organization's Cursor settings. A marketplace installation
> with the same plugin name takes precedence over a local copy.
> See [Cursor's local plugin installation guide](https://cursor.com/docs/plugins#test-plugins-locally).

### Try it in Cursor

Paste these prompts into **Cursor's Agent chat**, in order:

**1. Protect an email**

```text
Protect email alex@example.com using Protegrity MCP.
```

Expect a protected email; `@example.com` stays unchanged.

**2. Restore it**

```text
Restore the protected value you just returned using the same email data element.
```

With authorized recovery, expect `alex@example.com`.

**3. Create and scan a test file**

```text
Create sample.csv with five fictional customer records for a PII discovery demo.
Include name, email and a test payment card column.
Then analyze sample.csv for sensitive data using Protegrity Data Discovery.
```

Review local PII findings before choosing redaction or protection. Save transformations to a new file.

Sign in through the chat flow and approve tool calls when prompted. Protect and unprotect need no Docker; file scanning uses Docker, and the agent guides you through any missing setup.

> [!NOTE]
> The bundled MCP configuration uses a test endpoint. Keep this first run to fictional data and confirm
> your organization's approved endpoint before working with real records.

---

<p align="center">
<a href="LICENSE">MIT License</a> &middot;
<a href="https://developer.docs.protegrity.com/docs/">AI Developer Edition Docs</a> &middot;
<a href="https://github.com/Protegrity-AI-Developer-Edition/protegrity-ai-developer-edition">Developer Edition on GitHub</a>
</p>
