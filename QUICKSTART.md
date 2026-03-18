# Quick Start Guide

## Installation & Setup

### 1. Install Dependencies
```bash
cd semantique_layer
npm install
```

### 2. Compile TypeScript
```bash
npm run build
```

### 3. Run Tests
```bash
npm test                    # Run all tests once
npm run test:watch         # Watch mode (reruns on changes)
npm run test:coverage      # Generate coverage report
```

### 4. Run Examples
```bash
npx ts-node example.ts
```

---

## Basic Usage

### Simple Query Resolution
```typescript
import { HybridSemanticLayer } from './index';
import { StructuredIntent } from './types';

// Initialize
const layer = new HybridSemanticLayer('./catalog');

// Create intent
const intent: StructuredIntent = {
  raw_query: 'Revenue by region',
  action: 'breakdown',
  concepts: [
    { label: 'revenue', role: 'metric' },
    { label: 'region', role: 'dimension' },
  ],
};

// Resolve
const result = await layer.resolve(intent);

// Use result
console.log(result.metrics);         // Resolved metrics
console.log(result.dimensions);      // Resolved dimensions
console.log(result.joins);           // Required SQL joins
console.log(result.confidence);      // Resolution confidence
console.log(result.warnings);        // Any warnings
```

---

## Common Patterns

### Multi-language Query
```typescript
const intent: StructuredIntent = {
  raw_query: 'Chiffre d\'affaires par région',
  action: 'breakdown',
  concepts: [
    { label: 'chiffre d\'affaires', role: 'metric' },  // French
    { label: 'region', role: 'dimension' },
  ],
};

const result = await layer.resolve(intent);
// Result: net_revenue metric matched via French alias
```

### Query with Filters
```typescript
const intent: StructuredIntent = {
  raw_query: 'Revenue for France and Italy',
  action: 'aggregate',
  concepts: [
    { label: 'revenue', role: 'metric' },
  ],
  filters: [
    { concept: 'region', operator: 'in', value: 'France, Italy' },
  ],
};

const result = await layer.resolve(intent);
// Result: Metric + filter with SQL operator
```

### Time-series Query
```typescript
const intent: StructuredIntent = {
  raw_query: 'Monthly revenue trend',
  action: 'trend',
  concepts: [
    { label: 'revenue', role: 'metric' },
  ],
  time_range: { type: 'relative', value: 'last 12 months' },
  granularity: 'month',
};

const result = await layer.resolve(intent);
```

### Multi-entity Query (Graph Resolution)
```typescript
const intent: StructuredIntent = {
  raw_query: 'Orders by salesperson and product category',
  action: 'breakdown',
  concepts: [
    { label: 'orders', role: 'metric' },
    { label: 'salesperson', role: 'dimension' },
    { label: 'product category', role: 'dimension' },
  ],
};

const result = await layer.resolve(intent);
// Result: Includes joins extracted from entity graph
```

---

## Understanding Results

### Resolution Strategy
- **classic**: Fast catalog-based resolution
- **graph**: Fallback graph traversal
- **hybrid**: Both resolvers contributed

### Confidence Levels
- **1.0**: Exact catalog match
- **0.95**: Alias match
- **0.7-0.9**: Fuzzy match
- **0.5-0.8**: Graph resolution
- **<0.3**: Low confidence (check warnings)

### Warning Types
- `ambiguous_concept`: Multiple interpretations
- `multiple_paths`: Multiple join paths found
- `missing_metric`: Metric not found
- `missing_dimension`: Dimension not found
- `low_confidence`: Resolution quality concern

---

## Adding New Catalog Items

### Add a Metric
Edit `catalog/metrics.yaml`:
```yaml
my_revenue:
  label: My Revenue
  expression: "SUM(sales.amount)"
  aggregation: sum
  format: currency
  table_refs: [sales]
  aliases: [revenue, my revenue, revenu, mon revenu]
```

### Add a Dimension
Edit `catalog/dimensions.yaml`:
```yaml
my_segment:
  label: My Segment
  column_ref: customers.my_segment_code
  table_ref: customers
  data_type: string
  aliases: [segment, my segment]
```

After editing YAML, restart the application or reload catalogs:
```typescript
await layer.reloadCatalogs();
```

---

## Testing Your Changes

### Run Full Test Suite
```bash
npm test
```

### Run Specific Test
```bash
npm test -- --testNamePattern="Classic Fast-Path"
```

### Check Coverage
```bash
npm run test:coverage
```

### View Coverage Report
```bash
# Coverage report appears in console
# Detailed HTML report available after coverage run
```

---

## Linting & Code Quality

### Check Code Quality
```bash
npm run lint
```

### Auto-fix Issues
```bash
npm run lint:fix
```

### Production Build
```bash
npm run build
# Output compiled to dist/
```

---

## Integration Example

### REST API Integration
```typescript
import express from 'express';
import { HybridSemanticLayer } from './index';

const app = express();
const layer = new HybridSemanticLayer('./catalog');

app.post('/api/query', async (req, res) => {
  const intent = req.body;  // StructuredIntent
  const result = await layer.resolve(intent);
  res.json(result);
});

app.listen(3000, () => console.log('Ready'));
```

### GraphQL Integration
```typescript
// Could generate queries from resolved context
const query = {
  metrics: result.metrics,
  dimensions: result.dimensions,
  filters: result.filters,
  joins: result.joins,
};
// Then build GraphQL/SQL query string
```

---

## Troubleshooting

### Query Not Resolving
1. Check YAML catalogs exist: `./catalog/metrics.yaml`, etc.
2. Verify concept label matches catalog (or alias)
3. Check for typos: fuzzy match has limit of 2 character distance
4. Check warnings in result for hints

### Low Confidence Score
1. If < 0.85, may be fuzzy match - verify intent
2. If < 0.5, only partial resolution - check warnings
3. Review catalog definitions for missing aliases

### Build Errors
1. Run `npm install` to ensure dependencies installed
2. Check Node version: requires Node 16+
3. TypeScript errors: run `npm run lint` for details

### Test Failures
1. Run `npm run test:watch` to debug specific test
2. Check YAML catalog paths are correct
3. Verify example.ts runs with `npx ts-node example.ts`

---

## Performance Tips

- **Cache Results**: Common queries should be cached client-side
- **Batch Queries**: Resolve multiple intents at once
- **Monitor Confidence**: Use confidence < 0.5 as signal to refine catalogs
- **Verify Joins**: For complex queries, check join paths in result

---

## Next Steps

1. Review [README.md](./README.md) for full architecture
2. Review [example.ts](./example.ts) for all scenarios
3. Check [__tests__/semantic_layer.test.ts](./__tests__/semantic_layer.test.ts) for test patterns
4. Explore [catalog files](./catalog/) for existing metrics/dimensions
5. Run `npm run test:coverage` to understand coverage

---

## Files Reference

| File | Purpose |
|------|---------|
| `index.ts` | Main entry point (HybridSemanticLayer class) |
| `types.ts` | Type definitions |
| `classic_resolver.ts` | Fast-path resolver |
| `graph_resolver.ts` | Graph fallback resolver |
| `merger.ts` | Result merging |
| `catalog/metrics.yaml` | Metric definitions |
| `catalog/dimensions.yaml` | Dimension definitions |
| `catalog/entities.yaml` | Entity graph |
| `example.ts` | Usage examples |
| `README.md` | Full documentation |
| `package.json` | Dependencies |

---

## Support

- 📖 See [README.md](./README.md) for comprehensive docs
- 🧪 See [__tests__](.//__tests__/) for test examples
- 💡 See [example.ts](./example.ts) for usage patterns
- 🔧 See [MANIFEST.md](./MANIFEST.md) for implementation details


