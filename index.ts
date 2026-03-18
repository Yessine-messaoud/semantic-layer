// semantic_layer/index.ts
// Main orchestrator for the hybrid semantic layer

import * as YAML from 'js-yaml';
import * as fs from 'fs';
import * as path from 'path';

import {
  StructuredIntent,
  ResolvedSemanticContext,
  ResolvedDimension,
  ResolvedMetric,
  MetricDefinition,
  DimensionDefinition,
  MetricCatalog,
  DimensionCatalog,
  EntityGraph,
} from './types';
import { ClassicResolver } from './classic_resolver';
import { GraphResolver } from './graph_resolver';
import { ResolutionMerger } from './merger';

interface HybridSemanticLayerOptions {
  cubeMetaUrl?: string;
  cubeApiToken?: string;
}

export class HybridSemanticLayer {
  private catalogPath: string;
  private classicResolver: ClassicResolver;
  private graphResolver: GraphResolver;
  private merger: ResolutionMerger;
  private metricCatalog: MetricCatalog;
  private dimensionCatalog: DimensionCatalog;
  private entityGraph: EntityGraph;
  private watchers: fs.FSWatcher[] = [];
  private options: HybridSemanticLayerOptions;

  constructor(catalogPath: string = './catalog', options: HybridSemanticLayerOptions = {}) {
    this.catalogPath = catalogPath;
    this.options = options;

    // Load catalogs from YAML
    this.metricCatalog = this.loadYAML<MetricCatalog>(path.join(catalogPath, 'metrics.yaml'));
    this.dimensionCatalog = this.loadYAML<DimensionCatalog>(path.join(catalogPath, 'dimensions.yaml'));
    this.entityGraph = this.loadYAML<EntityGraph>(path.join(catalogPath, 'entities.yaml'));

    // Initialize resolvers and merger
    this.classicResolver = new ClassicResolver(this.metricCatalog, this.dimensionCatalog, this.options);
    this.graphResolver = new GraphResolver(
      this.entityGraph
    );
    this.merger = new ResolutionMerger();
  }

  /**
   * Main entry point: resolve a structured intent
   */
  async resolve(intent: StructuredIntent): Promise<ResolvedSemanticContext> {
    // Step 1: Classic resolution (fast path)
    const classicResult = await this.classicResolver.resolve(intent.concepts, intent.filters);

    // Step 2: Check if fully resolved
    if (this.classicResolver.isFullyResolved(classicResult)) {
      // Short-circuit to fast path
      return {
        resolution_strategy: 'classic',
        confidence: classicResult.confidence,
        metrics: classicResult.metrics,
        dimensions: classicResult.dimensions,
        filters: classicResult.filters,
        joins: [],
        warnings: [],
      };
    }

    // Step 3: Graph resolution for unresolved concepts (fallback)
    let graphResult = null;
    if (classicResult.unresolved_concepts.length > 0) {
      // Determine anchor entities from resolved dimensions
      const anchorEntities = this.extractAnchorEntities(
        classicResult.dimensions,
        classicResult.metrics
      );

      if (anchorEntities.length > 0) {
        graphResult = await this.graphResolver.resolve(
          classicResult.unresolved_concepts,
          anchorEntities
        );
      }
    }

    // Step 4: Merge results
    const mergedContext = this.merger.merge(
      classicResult,
      graphResult,
      classicResult.unresolved_concepts.length
    );

    // Step 5: Validate
    const validation = this.merger.validate(mergedContext);
    if (!validation.valid) {
      console.warn('Semantic resolution validation warnings:', validation.errors);
    }

    return mergedContext;
  }

  /**
   * Extract anchor entities from resolved concepts
   */
  private extractAnchorEntities(dimensions: ResolvedDimension[], metrics: ResolvedMetric[]): string[] {
    const anchors: string[] = [];

    // Extract table references and map to entities
    for (const dim of dimensions) {
      const table = dim.table_ref;
      const entity = this.entityGraph.entities.find(e => e.table === table);
      if (entity && !anchors.includes(entity.name)) {
        anchors.push(entity.name);
      }
    }

    for (const metric of metrics) {
      for (const table of metric.table_refs) {
        const entity = this.entityGraph.entities.find(e => e.table === table);
        if (entity && !anchors.includes(entity.name)) {
          anchors.push(entity.name);
        }
      }
    }

    return anchors;
  }

  /**
   * Load YAML catalog file
   */
  private loadYAML<T>(filePath: string): T {
    try {
      const fileContent = fs.readFileSync(filePath, 'utf8');
      return YAML.load(fileContent) as T;
    } catch (error) {
      console.error(`Failed to load YAML file: ${filePath}`);
      throw error;
    }
  }

  /**
   * Reload all catalogs and rebuild resolvers
   */
  async reloadCatalogs(): Promise<void> {
    this.metricCatalog = this.loadYAML<MetricCatalog>(path.join(this.catalogPath, 'metrics.yaml'));
    this.dimensionCatalog = this.loadYAML<DimensionCatalog>(path.join(this.catalogPath, 'dimensions.yaml'));
    this.entityGraph = this.loadYAML<EntityGraph>(path.join(this.catalogPath, 'entities.yaml'));

    this.classicResolver = new ClassicResolver(this.metricCatalog, this.dimensionCatalog, this.options);
    this.graphResolver = new GraphResolver(this.entityGraph);
  }

  /**
   * Watch catalog files in development and auto-reload when they change
   */
  watchCatalogs(): void {
    this.unwatchCatalogs();

    const files = ['metrics.yaml', 'dimensions.yaml', 'entities.yaml'];
    for (const file of files) {
      const fullPath = path.join(this.catalogPath, file);
      const watcher = fs.watch(fullPath, async eventType => {
        if (eventType === 'change') {
          await this.reloadCatalogs();
        }
      });
      this.watchers.push(watcher);
    }
  }

  /**
   * Stop watching catalog files
   */
  unwatchCatalogs(): void {
    for (const watcher of this.watchers) {
      watcher.close();
    }
    this.watchers = [];
  }

  /**
   * Get all available metrics
   */
  getAvailableMetrics(): string[] {
    return Object.keys(this.metricCatalog);
  }

  /**
   * Get all available dimensions
   */
  getAvailableDimensions(): string[] {
    return Object.keys(this.dimensionCatalog);
  }

  /**
   * Get metric definition
   */
  getMetricDefinition(metricName: string): MetricDefinition | undefined {
    return this.metricCatalog[metricName];
  }

  /**
   * Get dimension definition
   */
  getDimensionDefinition(dimensionName: string): DimensionDefinition | undefined {
    return this.dimensionCatalog[dimensionName];
  }
}

// Export public API
export { StructuredIntent, ResolvedSemanticContext } from './types';
