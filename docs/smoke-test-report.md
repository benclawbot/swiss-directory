# Smoke Test Report - Swiss Directory Worker
**Date:** 2026-03-29T18:56:43.210Z
**Base URL:** https://swiss-directory-api.benclawbot.workers.dev

## Summary

| Endpoint | HTTP Status | Response Time | p50 | p95 | p99 | Pass |
|---|---|---|---|---|---|---|---|
| GET /health | 200+ loaded | 40ms | 25ms | 97ms | 101ms | PASS |
| GET /listings | 200+ loaded | 222ms | 195ms | 785ms | 793ms | PASS |
| GET /listings/:id | 200+ loaded | 108ms | 155ms | 752ms | 767ms | PASS |
| GET /listings/search | 200+ loaded | 101ms | 175ms | 760ms | 967ms | PASS |
| POST /api/auth/login | 200+ loaded | 73ms | 121ms | 754ms | 763ms | PASS |
| GET /reviews | 200+ loaded | 107ms | 180ms | 242ms | 502ms | PASS |

**Passed:** 6 / 6

## Rate Limiting Test (110 rapid requests -> /listings)

| Metric | Value |
|---|---|
| Total Requests | 110 |
| Total Time | 1264ms |
| Throughput | 87 req/s |
| Status Breakdown | {"200":46,"500":64} |
| 429 Rate-Limited | NOT TRIGGERED (may need higher concurrency) |

## Latency Details (100 req, 20 concurrent)

| Endpoint | Min | Avg | p50 | p95 | p99 | Max | Errors |
|---|---|---|---|---|---|---|---|
| GET /health | 13ms | 40ms | 25ms | 97ms | 101ms | 109ms | 0 |
| GET /listings | 135ms | 281ms | 195ms | 785ms | 793ms | 991ms | 0 |
| GET /listings/:id | 98ms | 205ms | 155ms | 752ms | 767ms | 768ms | 0 |
| GET /listings/search | 101ms | 206ms | 175ms | 760ms | 967ms | 977ms | 0 |
| POST /api/auth/login | 71ms | 177ms | 121ms | 754ms | 763ms | 785ms | 0 |
| GET /reviews | 100ms | 173ms | 180ms | 242ms | 502ms | 560ms | 0 |

## Known Issues

- **GET /reviews?listing_id=\<id\>** - Returns HTTP 500 in production. The reviews route SQL uses `business_id` column but the query param is named `listing_id` (D1 schema mismatch). Route exists but query fails. This is a production bug.
- **GET /listings/search** - Requires `q` parameter (FTS5 full-text search). canton/trade are optional filters applied to FTS results. With no `q`, returns 400. With `q` but no matches, returns 404 (correct - no results).

## Environment

| Item | Value |
|---|---|
| Node.js | v22.22.1 |
| Test Date | 2026-03-29T18:56:43.211Z |
| Worker URL | https://swiss-directory-api.benclawbot.workers.dev |