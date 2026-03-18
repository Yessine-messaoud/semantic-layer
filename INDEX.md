# Project Index

## Current Status
- Build: passing
- Tests: passing (23 tests)
- API style: async (`resolve` returns `Promise<ResolvedSemanticContext>`)

## Core Source Files
- `types.ts`: shared contracts (`StructuredIntent`, `ResolvedSemanticContext`, catalogs, joins)
- `classic_resolver.ts`: catalog resolver + optional Cube meta bootstrap
- `graph_resolver.ts`: BFS traversal + join extraction with `cardinality`/`via_table`
- `merger.ts`: dedup + dynamic proportional confidence weighting
- `index.ts`: orchestrator, async resolve, `reloadCatalogs()`, `watchCatalogs()`

## Catalogs
- `catalog/metrics.yaml`
- `catalog/dimensions.yaml`
- `catalog/entities.yaml`

## Tests and Examples
- `__tests__/semantic_layer.test.ts`: 16 sections, 23 tests
- `example.ts`: async usage examples

## Runtime and Integration
- `docker-compose.yml`: Cube + Postgres stack for local integration
- `cube/conf/schema/orders.js`: initial Cube schema
- `cube/conf/schema/customers.js`: initial Cube schema

## Tooling
- `package.json`
- `tsconfig.json`
- `jest.config.js`
- `.eslintrc.json`
- `.gitignore`

## Documentation
- `README.md`: architecture and API reference
- `QUICKSTART.md`: practical setup and usage
- `DEPLOYMENT.md`: deployment and operational guidance
- `MANIFEST.md`: implementation inventory
- `SUMMARY.md`: delivery summary
