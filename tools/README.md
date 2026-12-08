# Protegrity Tools

Reusable Node.js tools for file-based data discovery workflows. Any LLM or agent can invoke these tools via CLI or by importing modules.

## Layout

```
tools/
├── src/
│   ├── extract/     # Normalize supported files for Discovery API input
│   ├── classify/    # Classify content via Discovery API
│   ├── assess/      # Map entities to compliance and recommended actions
│   ├── transform/   # Apply transformations (redact today, protect later)
│   └── lib/         # Shared helpers
└── test/            # Unit tests mirroring src/
```

## Supported file formats

`.txt`, `.log`, `.env`, `.conf`, `.ini`, `.cfg`, `.toml`, `.csv`, `.tsv`, `.json`, `.yaml`, `.yml`, `.xml`, `.sql`

Unsupported formats (e.g. `.pdf`, `.docx`) return a clear error explaining that the Protegrity Discovery API only accepts plain text and CSV content.

## CLI usage

Classify a file:

```bash
node tools/src/classify/run.js --file path/to/data.csv
```

Redact a file (writes `<name>.redacted<ext>` by default):

```bash
node tools/src/transform/run.js --file path/to/data.env
node tools/src/transform/run.js --file path/to/data.env --output /tmp/safe.env
```

Assess compliance and actions from entity types or a classify report:

```bash
node tools/src/assess/run.js --entities SOCIAL_SECURITY_ID,CREDIT_CARD
echo '{"classifications":{"SOCIAL_SECURITY_ID":[{"score":0.99}]}}' | node tools/src/assess/run.js
```

Command tools return **all** entities from the Discovery API. Hook profiles in `pii-hook-config.json` apply only to automatic hooks (`beforeSubmitPrompt`, `afterFileEdit`), not to classify/assess/redact commands.

Both tools also accept JSON on stdin:

```bash
echo '{"file":"path/to/data.csv"}' | node tools/src/classify/run.js
```

## Programmatic usage

```javascript
const { classifyFile } = require('./tools/src/classify/classify');
const { redactFile } = require('./tools/src/transform/redact');

const report = await classifyFile('data.csv');
const redacted = await redactFile('data.env');
```

## Tests

```bash
npm test
```
