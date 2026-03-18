// semantic_layer/types.ts
// Shared TypeScript interfaces for the hybrid semantic layer

// ============================================================================
// INPUT: Structured Intent
// ============================================================================

export interface StructuredIntent {
  raw_query: string;
  action:
    | 'aggregate'
    | 'compare'
    | 'trend'
    | 'breakdown'
    | 'filter'
    | 'rank'
    | 'correlate'
    | 'distribute';
  concepts: Concept[];
  time_range?: {
    type: 'relative' | 'absolute';
    value: string; // e.g. "last 3 months", "2024-Q1"
  };
  granularity?: 'day' | 'week' | 'month' | 'quarter' | 'year';
  filters?: NLPFilter[];
}

export interface Concept {
  label: string; // as extracted from NLP, e.g. "monthly revenue"
  role: 'metric' | 'dimension' | 'entity' | 'unknown';
  modifiers?: string[];
}

export interface NLPFilter {
  concept: string;
  operator: string; // e.g. "equals", "greater than"
  value: string;
}

// ============================================================================
// OUTPUT: Resolved Semantic Context
// ============================================================================

export interface ResolvedSemanticContext {
  resolution_strategy: 'classic' | 'graph' | 'hybrid';
  confidence: number; // 0.0 → 1.0
  metrics: ResolvedMetric[];
  dimensions: ResolvedDimension[];
  filters: ResolvedFilter[];
  joins: RequiredJoin[];
  time_dimension?: ResolvedTimeDimension;
  warnings: SemanticWarning[];
}

export interface ResolvedMetric {
  name: string; // canonical name, e.g. "net_revenue"
  label: string; // display label
  expression: string; // SQL expression
  table_refs: string[];
  aggregation: 'SUM' | 'AVG' | 'COUNT' | 'COUNT_DISTINCT' | 'MIN' | 'MAX' | 'CUSTOM';
  format?: string; // e.g. "currency:USD"
}

export interface ResolvedDimension {
  name: string;
  label: string;
  column_ref: string; // e.g. "customers.region_code"
  table_ref: string;
  data_type: 'string' | 'integer' | 'date' | 'boolean' | 'enum';
  enum_values?: string[];
}

export interface ResolvedFilter {
  column_ref: string;
  operator: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'IN' | 'NOT IN' | 'LIKE' | 'BETWEEN';
  value: string | string[] | number | [number, number];
  data_type: string;
}

export interface RequiredJoin {
  from_table: string;
  to_table: string;
  join_type: 'INNER' | 'LEFT' | 'RIGHT';
  cardinality?: '1:1' | '1:N' | 'N:1' | 'N:M';
  on_clause: string; // e.g. "orders.customer_id = customers.id"
  via_table?: string;
  via_path?: string[]; // graph traversal path
}

export interface ResolvedTimeDimension {
  column_ref: string;
  table_ref: string;
  truncation: 'day' | 'week' | 'month' | 'quarter' | 'year';
  range_start?: string; // ISO date
  range_end?: string;
}

export interface SemanticWarning {
  type: 'ambiguous_concept' | 'missing_metric' | 'multiple_paths' | 'low_confidence';
  message: string;
  concept_label?: string;
  suggested_alternatives?: string[];
}

// ============================================================================
// CATALOG STRUCTURES
// ============================================================================

export interface MetricDefinition {
  label: string;
  aliases: string[];
  expression: string;
  table_refs: string[];
  aggregation: 'SUM' | 'AVG' | 'COUNT' | 'COUNT_DISTINCT' | 'MIN' | 'MAX' | 'CUSTOM';
  format?: string;
}

export interface MetricCatalog {
  [key: string]: MetricDefinition;
}

export interface DimensionDefinition {
  label: string;
  aliases: string[];
  column_ref: string;
  table_ref: string;
  data_type: 'string' | 'integer' | 'date' | 'boolean' | 'enum';
  enum_values?: string[];
}

export interface DimensionCatalog {
  [key: string]: DimensionDefinition;
}

// ============================================================================
// GRAPH STRUCTURES
// ============================================================================

export interface Entity {
  name: string;
  table: string;
  primary_key: string;
  attributes: EntityAttribute[];
}

export interface EntityAttribute {
  name: string;
  column: string;
  type: string;
  values?: string[];
}

export interface Relationship {
  from: string; // entity name
  to: string;
  name: string;
  cardinality: '1:1' | '1:N' | 'N:1' | 'N:M';
  join_type: 'INNER' | 'LEFT' | 'RIGHT';
  on_clause: string;
  via_table?: string;
}

export interface EntityGraph {
  entities: Entity[];
  relationships: Relationship[];
}

// ============================================================================
// RESOLVER OUTPUTS
// ============================================================================

export interface ClassicResolutionResult {
  metrics: ResolvedMetric[];
  dimensions: ResolvedDimension[];
  filters: ResolvedFilter[];
  unresolved_concepts: Concept[];
  confidence: number;
}

export interface GraphResolutionResult {
  metrics: ResolvedMetric[];
  dimensions: ResolvedDimension[];
  filters: ResolvedFilter[];
  joins: RequiredJoin[];
  confidence: number;
}
