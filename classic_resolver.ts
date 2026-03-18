// semantic_layer/classic_resolver.ts
// Catalog-based fast-path resolver for metrics and dimensions

import {
  Concept,
  ClassicResolutionResult,
  ResolvedMetric,
  ResolvedDimension,
  ResolvedFilter,
  MetricCatalog,
  DimensionCatalog,
  NLPFilter,
} from './types';

interface ClassicResolverOptions {
  cubeMetaUrl?: string;
  cubeApiToken?: string;
}

export class ClassicResolver {
  private metricCatalog: MetricCatalog;
  private dimensionCatalog: DimensionCatalog;
  private fuzzyThreshold = 2; // Levenshtein distance
  private cubeMetaUrl?: string;
  private cubeApiToken?: string;
  private cubeMetaLoaded = false;

  constructor(
    metricCatalog: MetricCatalog,
    dimensionCatalog: DimensionCatalog,
    options: ClassicResolverOptions = {}
  ) {
    this.metricCatalog = metricCatalog;
    this.dimensionCatalog = dimensionCatalog;
    this.cubeMetaUrl = options.cubeMetaUrl;
    this.cubeApiToken = options.cubeApiToken;
  }

  /**
   * Resolve all concepts using catalog
   */
  async resolve(concepts: Concept[], filters?: NLPFilter[]): Promise<ClassicResolutionResult> {
    await this.tryLoadCatalogsFromCubeMeta();

    const resolvedMetrics: ResolvedMetric[] = [];
    const resolvedDimensions: ResolvedDimension[] = [];
    const resolvedFilters: ResolvedFilter[] = [];
    const unresolvedConcepts: Concept[] = [];

    const confidences: number[] = [];

    // Process each concept
    for (const concept of concepts) {
      if (concept.role === 'metric' || concept.role === 'unknown') {
        const metricMatch = this.matchMetric(concept.label);
        if (metricMatch) {
          const { metric, confidence } = metricMatch;
          resolvedMetrics.push(metric);
          confidences.push(confidence);
        } else if (concept.role === 'metric') {
          unresolvedConcepts.push(concept);
        }
      }

      if (concept.role === 'dimension' || concept.role === 'unknown') {
        const dimensionMatch = this.matchDimension(concept.label);
        if (dimensionMatch) {
          const { dimension, confidence } = dimensionMatch;
          resolvedDimensions.push(dimension);
          confidences.push(confidence);
        } else if (concept.role === 'dimension') {
          unresolvedConcepts.push(concept);
        }
      }
    }

    // Process filters
    if (filters) {
      for (const filter of filters) {
        const resolvedFilter = this.resolveFilter(filter);
        if (resolvedFilter) {
          resolvedFilters.push(resolvedFilter);
        }
      }
    }

    // Calculate overall confidence
    const confidence =
      confidences.length > 0
        ? confidences.reduce((a, b) => a + b, 0) / confidences.length
        : 0;

    return {
      metrics: resolvedMetrics,
      dimensions: resolvedDimensions,
      filters: resolvedFilters,
      unresolved_concepts: unresolvedConcepts,
      confidence,
    };
  }

  /**
   * Optional Cube metadata bootstrap. If configured, it replaces in-memory catalogs.
   */
  private async tryLoadCatalogsFromCubeMeta(): Promise<void> {
    if (!this.cubeMetaUrl || this.cubeMetaLoaded) {
      return;
    }

    try {
      const headers: Record<string, string> = {};
      if (this.cubeApiToken) {
        headers.Authorization = this.cubeApiToken;
      }

      const response = await fetch(this.cubeMetaUrl, { headers });
      if (!response.ok) {
        return;
      }

      const payload = (await response.json()) as {
        cubes?: Array<{
          name: string;
          measures?: Array<{ name: string; title?: string; type?: string; sql?: string }>;
          dimensions?: Array<{
            name: string;
            title?: string;
            type?: string;
            sql?: string;
          }>;
        }>;
      };

      const metrics: MetricCatalog = {};
      const dimensions: DimensionCatalog = {};

      for (const cube of payload.cubes || []) {
        for (const measure of cube.measures || []) {
          const metricName = measure.name.split('.').pop() || measure.name;
          metrics[metricName] = {
            label: measure.title || metricName,
            aliases: [metricName, measure.title || metricName],
            expression: measure.sql || measure.name,
            table_refs: [cube.name.toLowerCase()],
            aggregation: this.mapCubeMeasureType(measure.type),
            format: 'number',
          };
        }

        for (const dimension of cube.dimensions || []) {
          const dimName = dimension.name.split('.').pop() || dimension.name;
          dimensions[dimName] = {
            label: dimension.title || dimName,
            aliases: [dimName, dimension.title || dimName],
            column_ref: dimension.sql || dimension.name,
            table_ref: cube.name.toLowerCase(),
            data_type: this.mapCubeDimensionType(dimension.type),
          };
        }
      }

      if (Object.keys(metrics).length > 0) {
        this.metricCatalog = metrics;
      }
      if (Object.keys(dimensions).length > 0) {
        this.dimensionCatalog = dimensions;
      }
      this.cubeMetaLoaded = true;
    } catch {
      // Ignore Cube bootstrap errors and keep YAML catalogs as fallback.
    }
  }

  private mapCubeMeasureType(type?: string):
    | 'SUM'
    | 'AVG'
    | 'COUNT'
    | 'COUNT_DISTINCT'
    | 'MIN'
    | 'MAX'
    | 'CUSTOM' {
    const normalized = (type || '').toLowerCase();
    if (normalized.includes('countdistinct')) return 'COUNT_DISTINCT';
    if (normalized.includes('count')) return 'COUNT';
    if (normalized.includes('avg')) return 'AVG';
    if (normalized.includes('min')) return 'MIN';
    if (normalized.includes('max')) return 'MAX';
    if (normalized.includes('sum')) return 'SUM';
    return 'CUSTOM';
  }

  private mapCubeDimensionType(type?: string): 'string' | 'integer' | 'date' | 'boolean' | 'enum' {
    const normalized = (type || '').toLowerCase();
    if (normalized.includes('time') || normalized.includes('date')) return 'date';
    if (normalized.includes('number') || normalized.includes('int')) return 'integer';
    if (normalized.includes('boolean')) return 'boolean';
    return 'string';
  }

  /**
   * Match a label against metric catalog
   */
  private matchMetric(
    label: string
  ): { metric: ResolvedMetric; confidence: number } | null {
    const normalized = label.toLowerCase().trim();

    // Exact match
    for (const [key, metricDef] of Object.entries(this.metricCatalog)) {
      if (key === normalized) {
        return {
          metric: {
            name: key,
            label: metricDef.label,
            expression: metricDef.expression,
            table_refs: metricDef.table_refs,
            aggregation: metricDef.aggregation,
            format: metricDef.format,
          },
          confidence: 1.0,
        };
      }
    }

    // Alias match
    for (const [key, metricDef] of Object.entries(this.metricCatalog)) {
      for (const alias of metricDef.aliases) {
        if (alias.toLowerCase() === normalized) {
          return {
            metric: {
              name: key,
              label: metricDef.label,
              expression: metricDef.expression,
              table_refs: metricDef.table_refs,
              aggregation: metricDef.aggregation,
              format: metricDef.format,
            },
            confidence: 0.95,
          };
        }
      }
    }

    // Fuzzy match
    for (const [key, metricDef] of Object.entries(this.metricCatalog)) {
      const keyDistance = this.levenshteinDistance(normalized, key);
      if (keyDistance <= this.fuzzyThreshold) {
        return {
          metric: {
            name: key,
            label: metricDef.label,
            expression: metricDef.expression,
            table_refs: metricDef.table_refs,
            aggregation: metricDef.aggregation,
            format: metricDef.format,
          },
          confidence: Math.max(0.5, 1.0 - keyDistance / 5),
        };
      }

      for (const alias of metricDef.aliases) {
        const aliasDistance = this.levenshteinDistance(normalized, alias.toLowerCase());
        if (aliasDistance <= this.fuzzyThreshold) {
          return {
            metric: {
              name: key,
              label: metricDef.label,
              expression: metricDef.expression,
              table_refs: metricDef.table_refs,
              aggregation: metricDef.aggregation,
              format: metricDef.format,
            },
            confidence: Math.max(0.5, 0.9 - aliasDistance / 5),
          };
        }
      }
    }

    return null;
  }

  /**
   * Match a label against dimension catalog
   */
  private matchDimension(
    label: string
  ): { dimension: ResolvedDimension; confidence: number } | null {
    const normalized = label.toLowerCase().trim();

    // Exact match
    for (const [key, dimDef] of Object.entries(this.dimensionCatalog)) {
      if (key === normalized) {
        return {
          dimension: {
            name: key,
            label: dimDef.label,
            column_ref: dimDef.column_ref,
            table_ref: dimDef.table_ref,
            data_type: dimDef.data_type,
            enum_values: dimDef.enum_values,
          },
          confidence: 1.0,
        };
      }
    }

    // Alias match
    for (const [key, dimDef] of Object.entries(this.dimensionCatalog)) {
      for (const alias of dimDef.aliases) {
        if (alias.toLowerCase() === normalized) {
          return {
            dimension: {
              name: key,
              label: dimDef.label,
              column_ref: dimDef.column_ref,
              table_ref: dimDef.table_ref,
              data_type: dimDef.data_type,
              enum_values: dimDef.enum_values,
            },
            confidence: 0.95,
          };
        }
      }
    }

    // Fuzzy match
    for (const [key, dimDef] of Object.entries(this.dimensionCatalog)) {
      const keyDistance = this.levenshteinDistance(normalized, key);
      if (keyDistance <= this.fuzzyThreshold) {
        return {
          dimension: {
            name: key,
            label: dimDef.label,
            column_ref: dimDef.column_ref,
            table_ref: dimDef.table_ref,
            data_type: dimDef.data_type,
            enum_values: dimDef.enum_values,
          },
          confidence: Math.max(0.5, 1.0 - keyDistance / 5),
        };
      }

      for (const alias of dimDef.aliases) {
        const aliasDistance = this.levenshteinDistance(normalized, alias.toLowerCase());
        if (aliasDistance <= this.fuzzyThreshold) {
          return {
            dimension: {
              name: key,
              label: dimDef.label,
              column_ref: dimDef.column_ref,
              table_ref: dimDef.table_ref,
              data_type: dimDef.data_type,
              enum_values: dimDef.enum_values,
            },
            confidence: Math.max(0.5, 0.9 - aliasDistance / 5),
          };
        }
      }
    }

    return null;
  }

  /**
   * Resolve filter from NLPFilter
   */
  private resolveFilter(filter: NLPFilter): ResolvedFilter | null {
    // Try to find dimension for filter concept
    const dimMatch = this.matchDimension(filter.concept);
    if (!dimMatch) {
      return null;
    }

    const { dimension } = dimMatch;

    // Map operator names to SQL operators
    const operatorMap: { [key: string]: ResolvedFilter['operator'] } = {
      equals: '=',
      'equal to': '=',
      'is': '=',
      'greater than': '>',
      'greater': '>',
      'less than': '<',
      'less': '<',
      'greater or equal': '>=',
      'gte': '>=',
      'less or equal': '<=',
      'lte': '<=',
      'not equal': '!=',
      'different': '!=',
      'in': 'IN',
      'not in': 'NOT IN',
      'between': 'BETWEEN',
      'like': 'LIKE',
      'contains': 'LIKE',
    };

    const sqlOp = operatorMap[filter.operator.toLowerCase()] || '=';

    // Parse value based on data type
    let parsedValue: string | string[] | number | [number, number] = filter.value;

    if (dimension.data_type === 'integer') {
      const numVal = parseInt(filter.value, 10);
      if (!isNaN(numVal)) {
        parsedValue = numVal;
      }
    } else if (sqlOp === 'BETWEEN' && filter.value.includes(',')) {
      const parts = filter.value.split(',').map(p => p.trim());
      if (parts.length === 2) {
        parsedValue = [parseInt(parts[0], 10), parseInt(parts[1], 10)];
      }
    }

    return {
      column_ref: dimension.column_ref,
      operator: sqlOp,
      value: parsedValue,
      data_type: dimension.data_type,
    };
  }

  /**
   * Levenshtein distance implementation
   */
  private levenshteinDistance(a: string, b: string): number {
    const aLen = a.length;
    const bLen = b.length;
    const dp: number[][] = Array(aLen + 1)
      .fill(null)
      .map(() => Array(bLen + 1).fill(0));

    for (let i = 0; i <= aLen; i++) dp[i][0] = i;
    for (let j = 0; j <= bLen; j++) dp[0][j] = j;

    for (let i = 1; i <= aLen; i++) {
      for (let j = 1; j <= bLen; j++) {
        if (a[i - 1] === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1];
        } else {
          dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
        }
      }
    }

    return dp[aLen][bLen];
  }

  /**
   * Check if resolution is complete
   */
  isFullyResolved(result: ClassicResolutionResult): boolean {
    return result.unresolved_concepts.length === 0 && result.confidence >= 0.85;
  }

  /**
   * Check if resolution is partial
   */
  isPartiallyResolved(result: ClassicResolutionResult): boolean {
    return (
      result.unresolved_concepts.length > 0 &&
      (result.metrics.length > 0 || result.dimensions.length > 0) &&
      result.confidence >= 0.5
    );
  }
}
