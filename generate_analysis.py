#!/usr/bin/env python3
"""
DAO Proposal AI Analysis Pipeline.
Fetches proposals from Snapshot GraphQL, analyzes each with Claude SDK (CLI),
outputs analysis.json for the dashboard frontend.

Usage: python generate_analysis.py
Uses Claude Code CLI (OAuth auth) — no API key needed.
"""

import json
import subprocess
import time
import logging
from datetime import datetime, timezone
from pathlib import Path

import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# --- Config ---
MODEL = "sonnet"  # claude CLI model alias
OUTPUT_PATH = Path(__file__).parent / "analysis.json"
SNAPSHOT_API = "https://hub.snapshot.org/graphql"
CURVE_DAO_API = "https://prices.curve.finance/v1/dao/proposals"
RATE_LIMIT_DELAY = 1.0

# Remove curve.eth from Snapshot — Curve uses on-chain Aragon, not Snapshot
SNAPSHOT_QUERY = """{
  proposals(
    where: { space_in: ["cvx.eth", "stakedao.eth", "uniswapgovernance.eth"], state: "all" }
    orderBy: "created"
    orderDirection: desc
    first: 30
  ) {
    id
    title
    body
    state
    created
    end
    scores_total
    scores
    choices
    space { id name }
    link
  }
}"""


def fetch_curve_onchain_proposals() -> list[dict]:
    """Fetch Curve DAO on-chain proposals from prices.curve.finance API."""
    log.info("Fetching Curve DAO on-chain proposals...")
    resp = requests.get(CURVE_DAO_API, timeout=45)
    resp.raise_for_status()
    data = resp.json()
    raw = data.get("proposals", [])
    log.info("Fetched %d Curve on-chain proposals", len(raw))

    # Convert to Snapshot-compatible format for unified processing
    proposals = []
    now = int(datetime.now(timezone.utc).timestamp())
    for p in raw:
        start = p.get("start_date", 0)
        # Curve votes last 7 days (604800 seconds)
        end = start + 604800
        yea = int(p.get("votes_for", "0")) / 1e18
        nay = int(p.get("votes_against", "0")) / 1e18
        total = yea + nay

        if now < end and not p.get("executed"):
            state = "active"
        else:
            state = "closed"

        proposals.append({
            "id": f"curve-{p['vote_type']}-{p['vote_id']}",
            "title": p.get("metadata", f"Curve DAO Vote #{p['vote_id']}"),
            "body": p.get("metadata", ""),
            "state": state,
            "created": start,
            "end": end,
            "scores_total": total,
            "scores": [yea, nay],
            "choices": ["For", "Against"],
            "space": {"id": "curve-dao", "name": "Curve DAO"},
            "link": f"https://curve.finance/dao/ethereum/proposals/{p['vote_type']}/{p['vote_id']}",
            "_source": "curve-onchain",
            "_vote_type": p.get("vote_type", "ownership"),
            "_vote_count": p.get("vote_count", 0),
            "_executed": p.get("executed", False),
        })

    return proposals


def fetch_proposals() -> list[dict]:
    """Fetch from both Snapshot and Curve on-chain, merge and sort by date."""
    # Snapshot proposals
    log.info("Fetching proposals from Snapshot...")
    resp = requests.post(
        SNAPSHOT_API,
        json={"query": SNAPSHOT_QUERY},
        headers={"Content-Type": "application/json"},
        timeout=30,
    )
    resp.raise_for_status()
    data = resp.json()
    if "errors" in data:
        raise RuntimeError(f"Snapshot GraphQL error: {data['errors'][0]['message']}")
    snapshot_proposals = data["data"]["proposals"]
    log.info("Fetched %d Snapshot proposals", len(snapshot_proposals))

    # Curve on-chain proposals
    try:
        curve_proposals = fetch_curve_onchain_proposals()
    except Exception as e:
        log.warning("Failed to fetch Curve on-chain proposals: %s", e)
        curve_proposals = []

    # Merge all proposals, sort by created date descending
    all_proposals = snapshot_proposals + curve_proposals
    all_proposals.sort(key=lambda p: p.get("created", 0), reverse=True)
    log.info("Total proposals: %d (Snapshot: %d, Curve on-chain: %d)",
             len(all_proposals), len(snapshot_proposals), len(curve_proposals))
    return all_proposals


def analyze_proposal(proposal: dict) -> dict:
    """Call Claude SDK (CLI) to analyze a single proposal."""
    body_text = (proposal.get("body") or "")[:2000]
    scores_str = ", ".join(
        f"{c}: {s:.1f}"
        for c, s in zip(proposal.get("choices", []), proposal.get("scores", []))
    )

    # Extra context for Curve on-chain proposals
    extra = ""
    if proposal.get("_source") == "curve-onchain":
        extra = f"\nVote type: {proposal.get('_vote_type', 'ownership')} (Curve DAO Aragon on-chain)"
        extra += f"\nVoter count: {proposal.get('_vote_count', 0)}"
        extra += f"\nExecuted: {proposal.get('_executed', False)}"

    prompt = f"""You are a DAO governance analyst for DeFi protocols (Curve, Convex, StakeDAO, Uniswap).
Analyze this proposal and respond with ONLY valid JSON (no markdown, no fences, no explanation):

Protocol: {proposal['space']['name']}
Title: {proposal['title']}
State: {proposal['state']}
Choices: {', '.join(proposal.get('choices', []))}
Scores: {scores_str}
Total votes: {proposal.get('scores_total', 0)}{extra}

Body (first 2000 chars):
{body_text}

JSON format:
{{"rationale": "2-3 sentences", "recommendation": "FOR/AGAINST/ABSTAIN", "confidence": 75, "impact": "Bullish/Bearish/Neutral", "impact_reason": "brief reason", "risks": ["risk1", "risk2"], "community_sentiment": "1 sentence summary of likely community reaction based on vote distribution and proposal content"}}"""

    result = subprocess.run(
        ["claude", "-p", prompt, "--model", MODEL, "--output-format", "text",
         "--strict-mcp-config"],
        capture_output=True, text=True, timeout=120,
    )

    if result.returncode != 0:
        raise RuntimeError(f"Claude CLI error: {result.stderr[:200]}")

    text = result.stdout.strip()
    # Strip markdown fences if present
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

    # Find JSON in response
    start = text.find("{")
    end = text.rfind("}") + 1
    if start >= 0 and end > start:
        text = text[start:end]

    parsed = json.loads(text)

    # Validate fields
    rec = parsed.get("recommendation", "ABSTAIN").upper()
    if rec not in ("FOR", "AGAINST", "ABSTAIN"):
        rec = "ABSTAIN"
    parsed["recommendation"] = rec

    parsed["confidence"] = max(0, min(100, int(parsed.get("confidence", 50))))

    impact = parsed.get("impact", "Neutral")
    if impact not in ("Bullish", "Bearish", "Neutral"):
        parsed["impact"] = "Neutral"

    risks = parsed.get("risks", [])
    if not isinstance(risks, list):
        risks = [str(risks)]
    parsed["risks"] = risks[:3]

    if "community_sentiment" not in parsed or not parsed["community_sentiment"]:
        parsed["community_sentiment"] = "Analysis pending"

    return parsed


def make_fallback(reason: str) -> dict:
    return {
        "rationale": f"Analysis unavailable — {reason}",
        "recommendation": "ABSTAIN",
        "confidence": 0,
        "impact": "Neutral",
        "impact_reason": "",
        "risks": [],
        "community_sentiment": "Analysis pending",
    }


def main():
    proposals = fetch_proposals()

    output = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model": "claude-sonnet-4-5 (SDK)",
        "mode": "claude-sdk",
        "proposals": {},
        "curve_proposals": [],  # embedded Curve on-chain data for frontend (avoids CORS)
    }

    # Embed Curve proposals for frontend consumption (browser can't fetch cross-origin)
    for p in proposals:
        if p.get("_source") == "curve-onchain":
            output["curve_proposals"].append({
                "id": p["id"],
                "title": p["title"],
                "state": p["state"],
                "created": p["created"],
                "end": p["end"],
                "scores_total": p["scores_total"],
                "scores": p["scores"],
                "choices": p["choices"],
                "space": p["space"],
                "link": p["link"],
                "_voteType": p.get("_vote_type", "ownership"),
                "_voteCount": p.get("_vote_count", 0),
                "_executed": p.get("_executed", False),
            })

    for i, p in enumerate(proposals):
        pid = p["id"]
        title = p["title"]
        log.info("[%d/%d] Analyzing: %s", i + 1, len(proposals), title[:60])

        try:
            analysis = analyze_proposal(p)
            output["proposals"][pid] = analysis
            log.info(
                "  -> %s (confidence: %d%%, impact: %s)",
                analysis["recommendation"],
                analysis["confidence"],
                analysis["impact"],
            )
        except json.JSONDecodeError as e:
            log.warning("  -> JSON parse error for '%s': %s", title[:40], e)
            output["proposals"][pid] = make_fallback("failed to parse AI response")
        except subprocess.TimeoutExpired:
            log.warning("  -> Timeout for '%s'", title[:40])
            output["proposals"][pid] = make_fallback("AI timeout")
        except Exception as e:
            log.warning("  -> Error for '%s': %s", title[:40], e)
            output["proposals"][pid] = make_fallback(str(e)[:100])

        if i < len(proposals) - 1:
            time.sleep(RATE_LIMIT_DELAY)

    OUTPUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False))
    log.info("Written %d analyses to %s", len(output["proposals"]), OUTPUT_PATH)


if __name__ == "__main__":
    main()
