# Project Summary

## Current Technical State
- Build: OK
- Tests: OK (`23/23`)
- Public resolve API: async

## What Is Updated
- Documentation aligned with current async API usage
- Dynamic merge weighting documented (no fixed 60/40)
- Test totals aligned to current suite
- Catalog examples aligned with current YAML format (flat aliases arrays)
- Relationship examples aligned with `from`/`to` and `via_table`
- Deployment snippets aligned with async handlers and `reloadCatalogs()`

## Important Runtime Features
- `HybridSemanticLayer.resolve(intent)` returns `Promise<ResolvedSemanticContext>`
- `reloadCatalogs()` for hot reload
- `watchCatalogs()` / `unwatchCatalogs()` for dev workflow
- Optional Cube metadata bootstrap in classic resolver

## Integration Assets
- `docker-compose.yml` for local Cube + Postgres
- initial Cube schemas in `cube/conf/schema/`

## Recommended Next Step
Run:
```bash
npm run build
npm test
```
to confirm local environment consistency after any future edits.
