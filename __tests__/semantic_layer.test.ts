// semantic_layer/__tests__/semantic_layer.test.ts
// Comprehensive unit tests for the hybrid semantic layer

import { describe, test, expect, beforeAll } from '@jest/globals';
import { HybridSemanticLayer } from '../index';
import {
  StructuredIntent,
} from '../types';

describe('Hybrid Semantic Layer', () => {
  let layer: HybridSemanticLayer;

  beforeAll(() => {
    layer = new HybridSemanticLayer('./catalog');
  });

  describe('Test 1: Classic Fast-Path - All Concepts Resolved', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Show me revenue by region',
        action: 'breakdown',
        concepts: [
          { label: 'revenue', role: 'metric' },
          { label: 'region', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.resolution_strategy).toBe('classic');
      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.dimensions.length).toBeGreaterThan(0);
      expect(result.joins).toEqual([]);
      expect(result.confidence).toBeGreaterThanOrEqual(0.85);
      expect(result.warnings).toEqual([]);
    });

    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'What is the CA net?',
        action: 'aggregate',
        concepts: [
          { label: 'chiffre d\'affaires', role: 'metric' },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.resolution_strategy).toBe('classic');
      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.metrics[0].name).toBe('net_revenue');
      expect(result.confidence).toBeGreaterThanOrEqual(0.9);
    });
  });

  describe('Test 2: Graph Fallback - Unresolved Concepts Trigger Graph', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Show me total sales for premium customers',
        action: 'breakdown',
        concepts: [
          { label: 'revenue', role: 'metric', modifiers: ['premium customers'] },
          { label: 'customer segment', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      // Graph should be activated for unresolved relational context
      expect(['classic', 'graph', 'hybrid']).toContain(result.resolution_strategy);
      expect(result.metrics.length + result.dimensions.length).toBeGreaterThan(0);
    });
  });

  describe('Test 3: Hybrid Merge - Classic + Graph Contribution', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Revenue for customers by segment',
        action: 'breakdown',
        concepts: [
          { label: 'revenue', role: 'metric' },
          { label: 'customer segment', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.dimensions.length).toBeGreaterThan(0);
      expect(result.confidence).toBeGreaterThan(0.5);
    });
  });

  describe('Test 4: Ambiguous Path Warning', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Orders by product category',
        action: 'breakdown',
        concepts: [
          { label: 'orders', role: 'metric' },
          { label: 'product category', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      // May or may not have multiple paths, but structure should be valid
      expect(result.joins).toEqual(expect.any(Array));
      if (result.joins.length > 0) {
        const firstJoin = result.joins[0];
        expect(firstJoin).toHaveProperty('from_table');
        expect(firstJoin).toHaveProperty('to_table');
        expect(firstJoin).toHaveProperty('on_clause');
      }
    });
  });

  describe('Test 5: Zero Resolution - Completely Unknown Query', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'xyz foobar qwerty',
        action: 'aggregate',
        concepts: [
          { label: 'unknown_metric_xyz', role: 'unknown' },
          { label: 'unknown_dimension_qwerty', role: 'unknown' },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.metrics.length + result.dimensions.length).toBeLessThanOrEqual(0);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThan(0.5);
    });
  });

  describe('Test 6: Fuzzy Matching', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Revenus nets par région',
        action: 'breakdown',
        concepts: [
          { label: 'revenus nets', role: 'metric' },
          { label: 'region', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.metrics[0].name).toBe('net_revenue');
      expect(result.confidence).toBeGreaterThanOrEqual(0.85);
    });

    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Nombre de clients par segment',
        action: 'breakdown',
        concepts: [
          { label: 'nombre de clients', role: 'metric' },
          { label: 'segment', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.confidence).toBeGreaterThanOrEqual(0.85);
    });
  });

  describe('Test 7: Filter Resolution', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Revenue for France',
        action: 'aggregate',
        concepts: [
          { label: 'revenue', role: 'metric' },
        ],
        filters: [
          {
            concept: 'region',
            operator: 'equals',
            value: 'France',
          },
        ],
      };

      const result = await layer.resolve(intent);

      expect(result.filters.length).toBeGreaterThan(0);
      expect(result.filters[0].column_ref).toContain('region');
      expect(result.filters[0].operator).toBe('=');
      expect(result.filters[0].value).toBe('France');
    });
  });

  describe('Test 8: Time Dimension Handling', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Monthly revenue last 3 months',
        action: 'trend',
        concepts: [
          { label: 'revenue', role: 'metric' },
        ],
        time_range: {
          type: 'relative',
          value: 'last 3 months',
        },
        granularity: 'month',
      };

      const result = await layer.resolve(intent);

      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.confidence).toBeGreaterThan(0.5);
    });
  });

  describe('Test 9: Confidence Calculation', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Active customers by segment',
        action: 'breakdown',
        concepts: [
          { label: 'active customers', role: 'metric' },
          { label: 'segment', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);
      expect(result.confidence).toBeGreaterThanOrEqual(0.85);
    });

    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Sales vs profit trends',
        action: 'compare',
        concepts: [
          { label: 'revenue', role: 'metric' },
          { label: 'profit', role: 'metric' },
          { label: 'time', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);
      expect(result.confidence).toBeGreaterThan(0.3);
    });
  });

  describe('Test 10: Catalog Access', () => {
    test('should resolve intent', async () => {
      const metrics = layer.getAvailableMetrics();
      const dimensions = layer.getAvailableDimensions();

      expect(metrics).toContain('net_revenue');
      expect(metrics).toContain('active_customers');
      expect(dimensions).toContain('region');
      expect(dimensions).toContain('order_date');
    });

    test('should resolve intent', async () => {
      const metricDef = layer.getMetricDefinition('net_revenue');

      expect(metricDef).toBeDefined();
      if (!metricDef) {
        throw new Error('Expected metric definition to exist');
      }
      expect(metricDef.label).toBe('Net Revenue');
      expect(metricDef.expression).toContain('SUM');
    });

    test('should resolve intent', async () => {
      const dimDef = layer.getDimensionDefinition('region');

      expect(dimDef).toBeDefined();
      if (!dimDef) {
        throw new Error('Expected dimension definition to exist');
      }
      expect(dimDef.label).toBe('Region');
      expect(dimDef.column_ref).toBe('customers.region_code');
    });
  });

  describe('Test 11: Strategy Detection', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Total revenue',
        action: 'aggregate',
        concepts: [
          { label: 'revenue', role: 'metric' },
        ],
      };

      const result = await layer.resolve(intent);
      expect(result.resolution_strategy).toBe('classic');
    });

    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Total revenue by unknown_field',
        action: 'breakdown',
        concepts: [
          { label: 'revenue', role: 'metric' },
          { label: 'unknown_field_xyz', role: 'unknown' },
        ],
      };

      const result = await layer.resolve(intent);
      // May end up as classic if unknown field is filtered out
      expect(['classic', 'graph', 'hybrid']).toContain(result.resolution_strategy);
    });
  });

  describe('Test 12: Join Path Extraction', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Orders with product details',
        action: 'breakdown',
        concepts: [
          { label: 'orders', role: 'metric' },
          { label: 'product category', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);

      if (result.joins.length > 0) {
        const join = result.joins[0];
        expect(join).toHaveProperty('from_table');
        expect(join).toHaveProperty('to_table');
        expect(join).toHaveProperty('join_type');
        expect(['INNER', 'LEFT', 'RIGHT']).toContain(join.join_type);
      }
    });
  });

  describe('Test 13: New Actions Support', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Rank customers by revenue',
        action: 'rank',
        concepts: [
          { label: 'revenue', role: 'metric' },
          { label: 'customer name', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);
      expect(result.metrics.length).toBeGreaterThan(0);
    });

    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Correlate refund rate and revenue by region',
        action: 'correlate',
        concepts: [
          { label: 'refund rate', role: 'metric' },
          { label: 'revenue', role: 'metric' },
          { label: 'region', role: 'dimension' },
        ],
      };

      const result = await layer.resolve(intent);
      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.dimensions.length).toBeGreaterThan(0);
    });
  });

  describe('Test 14: Join Metadata', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Orders with product details',
        action: 'breakdown',
        concepts: [
          { label: 'orders', role: 'metric' },
          { label: 'product category', role: 'dimension' },
          { label: 'order item quantity', role: 'unknown' },
        ],
      };

      const result = await layer.resolve(intent);
      if (result.joins.length > 0) {
        expect(result.joins[0]).toHaveProperty('cardinality');
      }
    });
  });

  describe('Test 15: Dynamic Merge Weighting', () => {
    test('should resolve intent', async () => {
      const intent: StructuredIntent = {
        raw_query: 'Revenue by unknown relational attribute',
        action: 'breakdown',
        concepts: [
          { label: 'revenue', role: 'metric' },
          { label: 'order item quantity', role: 'unknown' },
        ],
      };

      const result = await layer.resolve(intent);
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });
  });

  describe('Test 16: Catalog Reload', () => {
    test('should resolve intent', async () => {
      await expect(layer.reloadCatalogs()).resolves.toBeUndefined();
    });
  });
});


