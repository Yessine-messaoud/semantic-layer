// semantic_layer/merger.ts
// Merges and deduplicates results from classic and graph resolvers

import {
  ResolvedSemanticContext,
  ResolvedMetric,
  ResolvedDimension,
  ResolvedFilter,
  RequiredJoin,
  SemanticWarning,
  ClassicResolutionResult,
  GraphResolutionResult,
} from './types';

export class ResolutionMerger {
  /**
   * Merge results from classic and graph resolvers
   */
  merge(
    classicResult: ClassicResolutionResult | null,
    graphResult: GraphResolutionResult | null,
    unresolvedCount: number
  ): ResolvedSemanticContext {
    let strategy: 'classic' | 'graph' | 'hybrid' = 'classic';
    const warnings: SemanticWarning[] = [];

    // Determine strategy
    if (!classicResult && graphResult) {
      strategy = 'graph';
    } else if (classicResult && graphResult && unresolvedCount > 0) {
      strategy = 'hybrid';
    }

    // Deduplicate and merge metrics
    const metrics = this.mergeMetrics(
      classicResult?.metrics || [],
      graphResult?.metrics || []
    );

    // Deduplicate and merge dimensions
    const dimensions = this.mergeDimensions(
      classicResult?.dimensions || [],
      graphResult?.dimensions || [],
      warnings
    );

    // Merge filters
    const filters = this.mergeFilters(
      classicResult?.filters || [],
      graphResult?.filters || []
    );

    // Merge joins
    const joins = this.mergeJoins(
      graphResult?.joins || [],
      warnings
    );

    // Calculate confidence
    const classicResolvedCount =
      (classicResult?.metrics.length || 0) + (classicResult?.dimensions.length || 0);
    const graphResolvedCount =
      (graphResult?.metrics.length || 0) + (graphResult?.dimensions.length || 0);

    const confidence = this.calculateConfidence(
      classicResult?.confidence || 0,
      graphResult?.confidence || 0,
      strategy,
      metrics.length + dimensions.length,
      classicResolvedCount,
      graphResolvedCount
    );

    // Add warnings for unresolved concepts
    if (unresolvedCount > 0) {
      warnings.push({
        type: 'missing_metric',
        message: `${unresolvedCount} concept(s) could not be resolved`,
      });
    }

    // Low confidence warning
    if (confidence < 0.5) {
      warnings.push({
        type: 'low_confidence',
        message: `Resolution confidence is low (${(confidence * 100).toFixed(1)}%). Results may be inaccurate.`,
      });
    }

    return {
      resolution_strategy: strategy,
      confidence,
      metrics,
      dimensions,
      filters,
      joins,
      warnings,
    };
  }

  /**
   * Merge metric arrays with deduplication
   */
  private mergeMetrics(classicMetrics: ResolvedMetric[], graphMetrics: ResolvedMetric[]): ResolvedMetric[] {
    const metricMap = new Map<string, ResolvedMetric>();

    // Add classic metrics (higher priority)
    for (const metric of classicMetrics) {
      metricMap.set(metric.name, metric);
    }

    // Add graph metrics only if not duplicated
    for (const metric of graphMetrics) {
      if (!metricMap.has(metric.name)) {
        metricMap.set(metric.name, metric);
      }
    }

    return Array.from(metricMap.values());
  }

  /**
   * Merge dimension arrays with conflict detection
   */
  private mergeDimensions(
    classicDimensions: ResolvedDimension[],
    graphDimensions: ResolvedDimension[],
    warnings: SemanticWarning[]
  ): ResolvedDimension[] {
    const dimensionMap = new Map<string, ResolvedDimension>();

    // Add classic dimensions (higher priority)
    for (const dim of classicDimensions) {
      dimensionMap.set(dim.name, dim);
    }

    // Merge graph dimensions
    for (const dim of graphDimensions) {
      if (dimensionMap.has(dim.name)) {
        // Check for conflicts
        const existing = dimensionMap.get(dim.name)!;
        if (existing.column_ref !== dim.column_ref) {
          warnings.push({
            type: 'ambiguous_concept',
            message: `Dimension '${dim.name}' maps to different columns: '${existing.column_ref}' vs '${dim.column_ref}'. Using classic resolver result.`,
            concept_label: dim.name,
            suggested_alternatives: [existing.column_ref, dim.column_ref],
          });
        }
      } else {
        dimensionMap.set(dim.name, dim);
      }
    }

    return Array.from(dimensionMap.values());
  }

  /**
   * Merge filter arrays
   */
  private mergeFilters(classicFilters: ResolvedFilter[], graphFilters: ResolvedFilter[]): ResolvedFilter[] {
    const filterMap = new Map<string, ResolvedFilter>();

    for (const filter of [...classicFilters, ...graphFilters]) {
      const key = filter.column_ref;
      if (!filterMap.has(key)) {
        filterMap.set(key, filter);
      }
    }

    return Array.from(filterMap.values());
  }

  /**
   * Merge join arrays with deduplication
   */
  private mergeJoins(
    graphJoins: RequiredJoin[],
    warnings: SemanticWarning[]
  ): RequiredJoin[] {
    const joinMap = new Map<string, RequiredJoin>();

    // Add graph joins
    for (const join of graphJoins) {
      const key = `${join.from_table}->${join.to_table}`;
      joinMap.set(key, join);
    }

    // Check for multiple paths
    if (graphJoins.length > 1) {
      const pathMap = new Map<string, RequiredJoin[]>();
      for (const join of graphJoins) {
        const key = `${join.from_table}->${join.to_table}`;
        if (!pathMap.has(key)) {
          pathMap.set(key, []);
        }
        pathMap.get(key)!.push(join);
      }

      for (const [key, joins] of pathMap.entries()) {
        if (joins.length > 1) {
          warnings.push({
            type: 'multiple_paths',
            message: `Multiple paths found for join ${key}. Using shortest path.`,
          });
        }
      }
    }

    return Array.from(joinMap.values());
  }

  /**
   * Calculate final confidence score
   */
  private calculateConfidence(
    classicConfidence: number,
    graphConfidence: number,
    strategy: 'classic' | 'graph' | 'hybrid',
    resolvedCount: number,
    classicResolvedCount: number,
    graphResolvedCount: number
  ): number {
    let confidence = 0;

    if (strategy === 'classic') {
      confidence = classicConfidence;
    } else if (strategy === 'graph') {
      confidence = graphConfidence;
    } else {
      // Hybrid: dynamic proportional weighting based on actual resolution contribution
      const totalResolvedByResolvers = classicResolvedCount + graphResolvedCount;
      const classicWeight =
        totalResolvedByResolvers > 0 ? classicResolvedCount / totalResolvedByResolvers : 0.5;
      const graphWeight =
        totalResolvedByResolvers > 0 ? graphResolvedCount / totalResolvedByResolvers : 0.5;
      confidence = classicConfidence * classicWeight + graphConfidence * graphWeight;
    }

    // Boost if multiple concepts resolved
    if (resolvedCount >= 2) {
      confidence = Math.min(1.0, confidence + 0.1);
    }

    return Math.max(0, Math.min(1.0, confidence));
  }

  /**
   * Validate merge results
   */
  validate(context: ResolvedSemanticContext): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check for empty resolving
    if (context.metrics.length === 0 && context.dimensions.length === 0) {
      errors.push('No metrics or dimensions resolved');
    }

    // Check join consistency
    for (const join of context.joins) {
      if (!join.on_clause) {
        errors.push(`Join from '${join.from_table}' to '${join.to_table}' missing on_clause`);
      }
    }

    // Check confidence threshold
    if (context.confidence < 0.3) {
      errors.push('Confidence too low for reliable query generation');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
