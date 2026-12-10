---
title: Data rules
status: decided
updated: 2026-12-10
sources:
  - "command: balaur.mjs seed"
---

# 🔒 Data rules

- A ticket folder is tracked and goes to each clone of the repository. It can hold names of customer environments and aggregated metrics. It never holds secrets, tokens, personal data, or customer row data.
- Canonical pages stay free of customer data.
- Never print a secret from a workflow log or from an environment variable.
- Never ask the user to paste a password or a token into chat.
