# Chado DAO Dashboard

AI-powered governance analysis for DeFi DAOs.

## Features

- **Multi-source proposals** — Snapshot (Convex, StakeDAO, Uniswap) + Curve on-chain (Aragon)
- **AI verdicts** — Claude-generated analysis per proposal with FOR/AGAINST/ABSTAIN recommendation
- **Confidence scores** — how certain the AI is about each verdict
- **Price impact** — estimated effect on relevant token prices
- **Live filtering** — by source, status, verdict

## Data Sources

- [Snapshot GraphQL API](https://hub.snapshot.org/graphql) — off-chain governance proposals
- [Curve on-chain API](https://prices.curve.finance) — Aragon DAO votes
- Claude AI (Anthropic) — proposal analysis and verdicts

## Tech Stack

- **Frontend**: Single-page HTML + vanilla JS + CSS (no framework)
- **Analysis pipeline**: Python (`generate_analysis.py`) — fetches proposals, runs Claude CLI for AI analysis, outputs `analysis.json`
- **Deployment**: Static files, served via any web server

## Usage

```bash
# Generate/update AI analysis
python generate_analysis.py

# Serve locally
python -m http.server 8080
```

## Screenshot

Dark terminal-style UI with proposal cards, AI verdicts, and filtering.

---

Part of **Synthesis Hackathon 2026** submission by [Chado Studio](https://github.com/chadoagent).
