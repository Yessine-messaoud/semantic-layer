// semantic_layer/example.ts
// Example usage of the hybrid semantic layer

import { HybridSemanticLayer } from './index';
import { StructuredIntent } from './types';

// Initialize the semantic layer
const layer = new HybridSemanticLayer('./catalog');

async function runExamples(): Promise<void> {
console.log('=== Hybrid Semantic Layer Examples ===\n');

// Example 1: Simple Metric + Dimension query (Classic Fast-Path)
console.log('Example 1: Classic Fast-Path Resolution');
console.log('----------------------------------------');
const intent1: StructuredIntent = {
  raw_query: 'Show me total revenue by region',
  action: 'breakdown',
  concepts: [
    { label: 'revenue', role: 'metric' },
    { label: 'region', role: 'dimension' },
  ],
};

const result1 = await layer.resolve(intent1);
console.log('Input:', intent1.raw_query);
console.log('Strategy:', result1.resolution_strategy);
console.log('Confidence:', result1.confidence.toFixed(2));
console.log('Metrics:', result1.metrics.map(m => m.name));
console.log('Dimensions:', result1.dimensions.map(d => d.name));
console.log('Warnings:', result1.warnings.length === 0 ? 'None' : result1.warnings);
console.log('');

// Example 2: Multilingual Alias (French)
console.log('Example 2: Multilingual Alias Recognition');
console.log('----------------------------------------');
const intent2: StructuredIntent = {
  raw_query: 'Quel est le chiffre d\'affaires net par pays?',
  action: 'breakdown',
  concepts: [
    { label: 'chiffre d\'affaires', role: 'metric' },
    { label: 'region', role: 'dimension' },
  ],
};

const result2 = await layer.resolve(intent2);
console.log('Input:', intent2.raw_query);
console.log('Strategy:', result2.resolution_strategy);
console.log('Confidence:', result2.confidence.toFixed(2));
console.log('Resolved Metrics:', result2.metrics.map(m => `${m.name} (${m.expression})`));
console.log('');

// Example 3: Filter Resolution
console.log('Example 3: Filter Resolution');
console.log('----------------------------------------');
const intent3: StructuredIntent = {
  raw_query: 'Revenue for France enterprise customers',
  action: 'aggregate',
  concepts: [
    { label: 'revenue', role: 'metric' },
  ],
  filters: [
    { concept: 'region', operator: 'equals', value: 'France' },
    { concept: 'customer segment', operator: 'equals', value: 'ENT' },
  ],
};

const result3 = await layer.resolve(intent3);
console.log('Input:', intent3.raw_query);
console.log('Strategy:', result3.resolution_strategy);
console.log('Metrics:', result3.metrics.map(m => m.name));
console.log('Filters:');
result3.filters.forEach(f => {
  console.log(`  - ${f.column_ref} ${f.operator} ${f.value}`);
});
console.log('');

// Example 4: Fuzzy Matching (Typo/Translation)
console.log('Example 4: Fuzzy Matching Recovery');
console.log('----------------------------------------');
const intent4: StructuredIntent = {
  raw_query: 'Show me clients actifs par categorie produit',
  action: 'breakdown',
  concepts: [
    { label: 'clients actifs', role: 'metric' },
    { label: 'categorie', role: 'dimension' },
  ],
};

const result4 = await layer.resolve(intent4);
console.log('Input:', intent4.raw_query);
console.log('Strategy:', result4.resolution_strategy);
console.log('Confidence:', result4.confidence.toFixed(2));
console.log('Resolved to:');
console.log('  Metrics:', result4.metrics.map(m => m.name));
console.log('  Dimensions:', result4.dimensions.map(d => d.name));
console.log('  Warnings:', result4.warnings.map(w => `${w.type}: ${w.message}`));
console.log('');

// Example 5: Time-based Query
console.log('Example 5: Time-based Aggregation');
console.log('----------------------------------------');
const intent5: StructuredIntent = {
  raw_query: 'Monthly revenue trend for the last quarter',
  action: 'trend',
  concepts: [
    { label: 'revenue', role: 'metric' },
  ],
  time_range: {
    type: 'relative',
    value: 'last quarter',
  },
  granularity: 'month',
};

const result5 = await layer.resolve(intent5);
console.log('Input:', intent5.raw_query);
console.log('Strategy:', result5.resolution_strategy);
console.log('Granularity:', intent5.granularity);
console.log('Metrics:', result5.metrics.map(m => m.name));
console.log('');

// Example 6: Complex Query with Joins (Graph Resolution)
console.log('Example 6: Graph-based Join Resolution');
console.log('----------------------------------------');
const intent6: StructuredIntent = {
  raw_query: 'Orders by salesperson and product category',
  action: 'breakdown',
  concepts: [
    { label: 'orders', role: 'metric' },
    { label: 'salesperson', role: 'dimension' },
    { label: 'product category', role: 'dimension' },
  ],
};

const result6 = await layer.resolve(intent6);
console.log('Input:', intent6.raw_query);
console.log('Strategy:', result6.resolution_strategy);
console.log('Confidence:', result6.confidence.toFixed(2));
console.log('Metrics:', result6.metrics.map(m => m.name));
console.log('Dimensions:', result6.dimensions.map(d => d.name));
if (result6.joins.length > 0) {
  console.log('Required Joins:');
  result6.joins.forEach((join, i) => {
    console.log(`  ${i + 1}. ${join.from_table} ${join.join_type} JOIN ${join.to_table} ON ${join.on_clause}`);
  });
}
console.log('');

// Example 7: Partial Resolution with Warnings
console.log('Example 7: Partial Resolution with Warnings');
console.log('----------------------------------------');
const intent7: StructuredIntent = {
  raw_query: 'Revenue and mystery_metric by unknown dimension',
  action: 'breakdown',
  concepts: [
    { label: 'revenue', role: 'metric' },
    { label: 'mystery_metric', role: 'metric' },
    { label: 'unknown dimension', role: 'dimension' },
  ],
};

const result7 = await layer.resolve(intent7);
console.log('Input:', intent7.raw_query);
console.log('Strategy:', result7.resolution_strategy);
console.log('Confidence:', result7.confidence.toFixed(2));
console.log('Resolved Metrics:', result7.metrics.map(m => m.name));
console.log('Resolved Dimensions:', result7.dimensions.map(d => d.name));
console.log('Warnings:');
if (result7.warnings.length > 0) {
  result7.warnings.forEach(w => {
    console.log(`  - [${w.type}] ${w.message}`);
  });
} else {
  console.log('  None');
}
console.log('');

// Example 8: Comparison Metric (Multiple Metrics)
console.log('Example 8: Multiple Metrics (Comparison)');
console.log('----------------------------------------');
const intent8: StructuredIntent = {
  raw_query: 'Compare revenue and refund rate by status',
  action: 'compare',
  concepts: [
    { label: 'revenue', role: 'metric' },
    { label: 'refund rate', role: 'metric' },
    { label: 'order status', role: 'dimension' },
  ],
};

const result8 = await layer.resolve(intent8);
console.log('Input:', intent8.raw_query);
console.log('Strategy:', result8.resolution_strategy);
console.log('Metrics:', result8.metrics.map(m => `${m.name} (${m.aggregation})`));
console.log('Dimensions:', result8.dimensions.map(d => d.name));
console.log('');

// Example 9: Catalog Inspection
console.log('Example 9: Catalog Inspection');
console.log('----------------------------------------');
const allMetrics = layer.getAvailableMetrics();
const allDimensions = layer.getAvailableDimensions();

console.log('Available Metrics:', allMetrics.slice(0, 5).join(', '), '...');
console.log('Available Dimensions:', allDimensions.slice(0, 5).join(', '), '...');

const metricDef = layer.getMetricDefinition('net_revenue');
if (metricDef) {
console.log('\nMetric Definition (net_revenue):');
console.log(`  Label: ${metricDef.label}`);
console.log(`  Expression: ${metricDef.expression}`);
console.log(`  Aggregation: ${metricDef.aggregation}`);
console.log(`  Aliases: ${metricDef.aliases.join(', ')}`);
}

const dimDef = layer.getDimensionDefinition('region');
if (dimDef) {
console.log('\nDimension Definition (region):');
console.log(`  Label: ${dimDef.label}`);
console.log(`  Column: ${dimDef.column_ref}`);
console.log(`  Table: ${dimDef.table_ref}`);
}
console.log('');

console.log('=== End of Examples ===');
}

runExamples().catch(error => {
  console.error('Failed to run examples:', error);
});
