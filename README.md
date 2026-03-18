# Hybrid Semantic Layer

A TypeScript-based intelligent query resolution system that combines **catalog-based** and **graph-based** resolution strategies to map natural language queries to business semantics.

## Architecture Overview

The semantic layer implements a **hybrid resolution pipeline** that:

1. **Fast-path resolution** via catalog lookup (metrics, dimensions)
2. **Fallback graph traversal** for relational queries
3. **Intelligent merging** of results with deduplication and conflict resolution
4. **Multi-language support** with fuzzy matching and confidence scoring

```
┌─────────────────────────────────────────────────────────────────┐
│                    Structured Intent                            │
│  (natural language NLP output with concepts & filters)          │
└────────────────────┬────────────────────────────────────────────┘
                     │
    ┌────────────────┴────────────────┐
    │                                 │
    ▼                                 ▼
┌─────────────────┐         ┌──────────────────┐
│  ClassicResolver│         │  GraphResolver   │
│  (Catalogs)     │         │  (BFS Traversal) │
└────────┬────────┘         └────────┬─────────┘
         │                           │
         └────────────┬──────────────┘
                      │
                      ▼
             ┌──────────────────┐
             │ ResolutionMerger │
             │ (Deduplication)  │
             └────────┬─────────┘
                      │
                      ▼
          ┌────────────────────────┐
          │ ResolvedSemanticContext│
          │ (metrics, dimensions,  │
          │  joins, filters)       │
          └────────────────────────┘
```

## Core Components

### 1. **types.ts** - Type Definitions
Shared TypeScript interfaces defining:
- `StructuredIntent`: Input query with concepts, filters, time range
- `ResolvedSemanticContext`: Output with metrics, dimensions, joins, warnings
- Catalog structures (MetricDefinition, DimensionDefinition, Entity, Relationship)

### 2. **classic_resolver.ts** - Catalog-Based Fast Path
High-performance resolution using static catalogs:
- **Exact matching** (confidence 1.0)
- **Alias matching** (confidence 0.95)
- **Fuzzy matching** via Levenshtein distance ≤ 2

Features:
- Multi-language alias support (English, French)
- Filter operator mapping (equals→=, greater_than→>, etc.)
- SQL constraint extraction

### 3. **graph_resolver.ts** - Relational Fallback
Uses breadth-first search (BFS) to traverse entity relationships:
- Finds shortest paths between entities
- Extracts SQL JOIN clauses automatically
- Detects ambiguous paths (multiple equal-cost routes)
- Supports forward and reverse relationship traversal

### 4. **merger.ts** - Result Deduplication
Intelligently combines results from both resolvers:
- Deduplicates metrics, dimensions, filters, joins
- Detects and resolves conflicts
- Weighted confidence scoring:
  - Pure classic/graph: 100% their score
  - Hybrid: dynamic proportional weighting based on classic vs graph resolved counts
- Comprehensive validation

### 5. **index.ts** - Main Orchestrator
Implements the full resolution pipeline:
1. Load YAML catalogs (metrics, dimensions, entities)
2. Classic resolution (fast path)
3. Check if fully resolved (confidence ≥ 0.85)
4. If not, activate graph resolver on unresolved concepts
5. Merge results
6. Validate output

## Configuration

### Available Catalogs

#### Metrics (`catalog/metrics.yaml`)
9 predefined metrics with:
- SQL aggregation expressions
- Multi-language aliases
- Format hints (currency, percentage)
- Table references

Example:
```yaml
net_revenue:
  label: Net Revenue
  expression: "SUM(orders.amount_usd) - SUM(refunds.amount_usd)"
  aggregation: sum
  format: currency
  table_refs: [orders, refunds]
  aliases: [revenue, net revenue, CA net, chiffre d'affaires, revenue net]
```

#### Dimensions (`catalog/dimensions.yaml`)
11 predefined dimensions with:
- Column and table mappings
- Data type hints
- Enum values (for categorical dimensions)
- Multi-language aliases

Example:
```yaml
customer_segment:
  label: Customer Segment
  column_ref: customers.segment_code
  table_ref: customers
  data_type: enum
  enum_values: [SMB, MID, ENT]
  aliases: [segment, customer segment, segment client]
```

#### Entities & Relationships (`catalog/entities.yaml`)
6 entities (Customer, Order, Product, OrderItem, Refund, Salesperson) with:
- Primary keys
- Table mappings
- 6 relationship definitions with JOIN clauses

Example:
```yaml
relationships:
  - name: PLACED
    from: Customer
    to: Order
    cardinality: "1:N"
    join_type: INNER
    on_clause: "customers.customer_id = orders.customer_id"
    via_table: orders
```

## Usage

### Basic Installation
```bash
npm install
npm run build
```

### Running Tests
```bash
npm test                    # Run once
npm run test:watch         # Watch mode
npm run test:coverage      # With coverage report
```

### Example Usage
```typescript
import { HybridSemanticLayer } from './index';
import { StructuredIntent } from './types';

const layer = new HybridSemanticLayer('./catalog');

const intent: StructuredIntent = {
  raw_query: 'Show me revenue by region',
  action: 'breakdown',
  concepts: [
    { label: 'revenue', role: 'metric' },
    { label: 'region', role: 'dimension' },
  ],
};

const result = await layer.resolve(intent);

console.log(result.metrics);        // [{ name: 'net_revenue', ... }]
console.log(result.dimensions);     // [{ name: 'region', ... }]
console.log(result.joins);          // []
console.log(result.confidence);     // 0.95
console.log(result.warnings);       // []
```

### Running the Example
```bash
npx ts-node example.ts
```

## Resolution Strategies

### Strategy 1: Classic (Fast-Path)
- All concepts found in catalogs
- No graph traversal needed
- Confidence ≥ 0.85
- Response time: ~10ms

### Strategy 2: Graph (Fallback)
- Classic resolver returns unresolved concepts
- BFS traversal finds relational paths
- Used for cross-entity queries
- Confidence 0.5-0.8

### Strategy 3: Hybrid (Combined)
- Classic resolves some concepts
- Graph resolves others
- Merged results with deduplication
- Confidence 0.5-0.9

## Test Coverage

Current suite: 23 tests grouped in 16 sections, including:

1. **Classic Fast-Path** - All concepts resolved from catalog
2. **Multilingual Support** - French aliases matched
3. **Graph Fallback** - Unresolved concepts trigger graph
4. **Hybrid Merge** - Classic + graph contribution
5. **Ambiguous Paths** - Multiple equal-cost routes detected
6. **Zero Resolution** - Unknown query handling
7. **Fuzzy Matching** - Typo/translation recovery
8. **Filter Resolution** - NLP filters → SQL operators
9. **Time Dimensions** - Temporal queries handled
10. **Confidence Scoring** - Varied resolution qualities
11. **Strategy Detection** - Correct strategy selection
12. **Join Path Extraction** - SQL JOIN generation
13. **New Actions** - rank and correlate scenarios
14. **Join Metadata** - cardinality presence
15. **Dynamic Merge Weighting** - bounded confidence checks
16. **Catalog Reload** - async reload behavior

Run with:
```bash
npm test
npm run test:coverage
```

## Advanced Features

### Multi-Language Support
The system recognizes queries in multiple languages (English, French) via alias matching:
```typescript
// French query → English metric
concepts: [{ label: 'chiffre d\'affaires', role: 'metric' }]
// Resolves to: net_revenue (confidence 0.95)
```

### Fuzzy Matching
Typos or slight variations are recognized:
```typescript
// Typo: "revenus nets" → "net_revenue" (Levenshtein distance = 2)
concepts: [{ label: 'revenus nets', role: 'metric' }]
// Matches with confidence 0.7-0.9 depending on distance
```

### Confidence Scoring
Helps consumers understand resolution quality:
- **1.0**: Exact catalog match
- **0.95**: Catalog alias match
- **0.7-0.9**: Fuzzy match
- **0.5-0.8**: Graph resolution
- **0.3-0.5**: Partial/ambiguous
- **<0.3**: Warning threshold

### Warning System
Emits warnings for:
- `ambiguous_concept`: Multiple interpretations
- `multiple_paths`: Multi-route graph traversal
- `missing_metric`: Metric not in catalog
- `missing_dimension`: Dimension not in catalog
- `low_confidence`: Resolution confidence < threshold

## Extending the System

### Adding a New Metric
Edit `catalog/metrics.yaml`:
```yaml
my_new_metric:
  label: My New Metric
  expression: "AVG(table.column)"
  aggregation: avg
  format: number
  table_refs: [table]
  aliases: [metric, new metric, nouvelle metrique]
```

### Adding a New Dimension
Edit `catalog/dimensions.yaml`:
```yaml
my_dimension:
  label: My Dimension
  column_ref: schema.table.column
  table_ref: schema.table
  data_type: string
  aliases: [dimension]
```

### Adding a New Relationship
Edit `catalog/entities.yaml`:
```yaml
relationships:
  - name: NEW_RELATION
    from: Entity1
    to: Entity2
    cardinality: "1:N"
    join_type: LEFT
    on_clause: "t1.id = t2.parent_id"
```

## Architecture Decisions

| Decision | Rationale |
|----------|-----------|
| TypeScript | Type safety, IDE support, easier maintenance |
| YAML catalogs | Human-editable, version-controllable |
| Levenshtein matching | Handles typos and language variations |
| BFS for graphs | Shortest paths, deterministic traversal |
| Weighted merge | Respects resolver confidence levels |
| Confidence scoring | Consumers understand resolution quality |

## Performance Characteristics

| Operation | Complexity | Time |
|-----------|-----------|------|
| Classic resolution | O(m + d) | ~10ms |
| Graph BFS | O(V + E) | ~50ms |
| Merge + validation | O(k log k) | ~5ms |
| **Total (worst case)** | **O(m + d + V + E)** | **~65ms** |

Where m=metrics, d=dimensions, V=entities, E=relationships, k=resolved items

## API Reference

### HybridSemanticLayer

```typescript
class HybridSemanticLayer {
  constructor(catalogPath?: string, options?: { cubeMetaUrl?: string; cubeApiToken?: string });
  
  resolve(intent: StructuredIntent): Promise<ResolvedSemanticContext>;
  reloadCatalogs(): Promise<void>;
  watchCatalogs(): void;
  unwatchCatalogs(): void;
  
  getAvailableMetrics(): string[];
  getAvailableDimensions(): string[];
  getMetricDefinition(name: string): MetricDefinition | undefined;
  getDimensionDefinition(name: string): DimensionDefinition | undefined;
}
```

### Key Types

```typescript
interface StructuredIntent {
  raw_query: string;
  action:
    | 'aggregate'
    | 'breakdown'
    | 'compare'
    | 'trend'
    | 'filter'
    | 'rank'
    | 'correlate'
    | 'distribute';
  concepts: Concept[];
  filters?: NLPFilter[];
  time_range?: { type: 'absolute' | 'relative'; value: string };
  granularity?: 'day' | 'week' | 'month' | 'quarter' | 'year';
}

interface ResolvedSemanticContext {
  resolution_strategy: 'classic' | 'graph' | 'hybrid';
  confidence: number;
  metrics: ResolvedMetric[];
  dimensions: ResolvedDimension[];
  filters: ResolvedFilter[];
  joins: RequiredJoin[];
  warnings: SemanticWarning[];
}
```

## Troubleshooting

### Low Confidence Scores
- Check if metric/dimension exists in catalog
- Add aliases for common variations
- Review fuzzy matching settings (max Levenshtein distance = 2)

### Multiple Paths Warning
- Indicates ambiguous graph traversal
- Consumers should verify intended join path
- Add business rules to disambiguate if needed

### Missing Metric/Dimension
- Verify item exists in appropriate YAML catalog
- Check YAML syntax (indentation, quotes)
- Rebuild and restart

## Future Enhancements

- [ ] Caching layer for common queries
- [ ] Machine learning for confidence calibration
- [ ] Relationship cardinality constraints
- [ ] Business rule engine for disambiguation
- [ ] Query generation (SQL, MDX, DAX)
- [ ] GraphQL schema generation
- [ ] Metric formula composition

## License

MIT

## Authors

TALAN Technologies

