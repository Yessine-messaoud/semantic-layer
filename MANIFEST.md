# Implementation Manifest

## Scope Delivered
This repository contains a TypeScript hybrid semantic layer with:
- catalog-based fast resolution
- graph-based fallback resolution
- merged semantic context output
- async orchestration
- documentation and tests

## Implemented Todo Highlights
- StructuredIntent actions extended: `filter`, `rank`, `correlate`, `distribute`
- `RequiredJoin` extended with `cardinality` and `via_table`
- Join metadata propagated from `catalog/entities.yaml` through graph resolver
- Confidence merge switched to dynamic proportional weighting
- `resolve()` migrated to async across orchestrator and resolvers
- New orchestration utilities: `reloadCatalogs()`, `watchCatalogs()`, `unwatchCatalogs()`
- Optional Cube metadata bootstrap in classic resolver (`cubeMetaUrl`, `cubeApiToken`)

## Validation State
- TypeScript build: passing
- Jest tests: passing (23 tests)

## Key Files
- Core: `types.ts`, `classic_resolver.ts`, `graph_resolver.ts`, `merger.ts`, `index.ts`
- Catalogs: `catalog/metrics.yaml`, `catalog/dimensions.yaml`, `catalog/entities.yaml`
- Tests: `__tests__/semantic_layer.test.ts`
- Ops: `docker-compose.yml`, `cube/conf/schema/orders.js`, `cube/conf/schema/customers.js`

## Notes
- Cube integration is scaffolded (compose + initial schemas + metadata bootstrap path)
- YAML catalogs remain the default source when Cube metadata is not configured or unavailable
