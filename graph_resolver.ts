// semantic_layer/graph_resolver.ts
// Graph traversal resolver for complex relational queries

import {
  Concept,
  GraphResolutionResult,
  EntityGraph,
  Entity,
  Relationship,
  ResolvedMetric,
  ResolvedDimension,
  RequiredJoin,
} from './types';

interface GraphNode {
  entity: Entity;
  distance: number;
  path: string[];
}

export class GraphResolver {
  private graph: EntityGraph;
  private adjacencyList: Map<string, Relationship[]> = new Map();

  constructor(
    graph: EntityGraph
  ) {
    this.graph = graph;
    this.buildAdjacencyList();
  }

  /**
   * Build adjacency list from relationships for fast lookup
   */
  private buildAdjacencyList(): void {
    for (const entity of this.graph.entities) {
      this.adjacencyList.set(entity.name, []);
    }

    for (const rel of this.graph.relationships) {
      const fromRels = this.adjacencyList.get(rel.from) || [];
      fromRels.push(rel);
      this.adjacencyList.set(rel.from, fromRels);
    }
  }

  /**
   * Resolve unresolved concepts using graph traversal
   */
  async resolve(
    unresolvedConcepts: Concept[],
    anchorEntities: string[]
  ): Promise<GraphResolutionResult> {
    const resolvedMetrics: ResolvedMetric[] = [];
    const resolvedDimensions: ResolvedDimension[] = [];
    const joinPaths: RequiredJoin[] = [];
    const confidences: number[] = [];

    // BFS from anchor entities to find unresolved concepts
    const allTraversedNodes = this.bfsMultiStart(anchorEntities);

    // Try to match unresolved concepts
    for (const concept of unresolvedConcepts) {
      let found = false;
      let minDistance = Infinity;
      let bestNode: GraphNode | null = null;

      // Find closest matching entity
      for (const node of allTraversedNodes) {
        const entity = node.entity;

        // Check if any attribute matches the concept
        for (const attr of entity.attributes) {
          if (
            this.conceptMatches(concept.label, attr.name) ||
            this.conceptMatches(concept.label, entity.name)
          ) {
            if (node.distance < minDistance) {
              minDistance = node.distance;
              bestNode = node;
              found = true;
            }
          }
        }
      }

      if (found && bestNode) {
        // Extract paths to join tables
        const joins = this.extractJoinsFromPath(
          bestNode.path
        );
        joinPaths.push(...joins);

        // Add as dimension or metric based on type
        if (concept.role === 'dimension' || concept.role === 'unknown') {
          const attr = bestNode.entity.attributes[0];
          resolvedDimensions.push({
            name: `${bestNode.entity.name.toLowerCase()}_${attr.name}`,
            label: `${bestNode.entity.name} - ${attr.name}`,
            column_ref: `${bestNode.entity.table}.${attr.column}`,
            table_ref: bestNode.entity.table,
            data_type: attr.type as 'string' | 'integer' | 'date' | 'boolean' | 'enum',
            enum_values: attr.values,
          });
          confidences.push(Math.max(0.5, 1.0 - bestNode.distance * 0.2));
        }
      }
    }

    const confidence =
      confidences.length > 0
        ? confidences.reduce((a, b) => a + b, 0) / confidences.length
        : 0;

    return {
      metrics: resolvedMetrics,
      dimensions: resolvedDimensions,
      filters: [],
      joins: joinPaths,
      confidence,
    };
  }

  /**
   * BFS from multiple starting entities
   */
  private bfsMultiStart(startEntities: string[]): GraphNode[] {
    const visited = new Set<string>();
    const queue: GraphNode[] = [];
    const results: GraphNode[] = [];

    // Add all start entities to queue
    for (const entityName of startEntities) {
      const entity = this.graph.entities.find(e => e.name === entityName);
      if (entity) {
        queue.push({
          entity,
          distance: 0,
          path: [entityName],
        });
      }
    }

    // BFS traversal
    while (queue.length > 0) {
      const currentNode = queue.shift()!;
      const currentEntity = currentNode.entity.name;

      if (visited.has(currentEntity)) {
        continue;
      }

      visited.add(currentEntity);
      results.push(currentNode);

      // Explore neighbors
      const rels = this.adjacencyList.get(currentEntity) || [];
      for (const rel of rels) {
        if (!visited.has(rel.to)) {
          const targetEntity = this.graph.entities.find(e => e.name === rel.to);
          if (targetEntity) {
            queue.push({
              entity: targetEntity,
              distance: currentNode.distance + 1,
              path: [...currentNode.path, rel.to],
            });
          }
        }
      }

      // Also explore reverse relationships (for more comprehensive coverage)
      for (const [source, relations] of this.adjacencyList.entries()) {
        for (const rel of relations) {
          if (rel.to === currentEntity && !visited.has(source)) {
            const sourceEntity = this.graph.entities.find(e => e.name === source);
            if (sourceEntity) {
              queue.push({
                entity: sourceEntity,
                distance: currentNode.distance + 1,
                path: [...currentNode.path, source],
              });
            }
          }
        }
      }
    }

    return results;
  }

  /**
   * Extract joins from entity path
   */
  private extractJoinsFromPath(
    path: string[]
  ): RequiredJoin[] {
    const joins: RequiredJoin[] = [];

    // Find relationships along the path
    for (let i = 0; i < path.length - 1; i++) {
      const currentEntity = path[i];
      const nextEntity = path[i + 1];

      // Forward relationship
      const rels = this.adjacencyList.get(currentEntity) || [];
      const rel = rels.find(r => r.to === nextEntity);

      if (rel) {
        const fromTable = this.graph.entities.find(e => e.name === rel.from)?.table;
        const toTable = this.graph.entities.find(e => e.name === rel.to)?.table;

        if (fromTable && toTable) {
          joins.push({
            from_table: fromTable,
            to_table: toTable,
            join_type: rel.join_type,
            cardinality: rel.cardinality,
            on_clause: rel.on_clause,
            via_table: rel.via_table,
            via_path: path.slice(0, i + 2),
          });
        }
      }
    }

    return joins;
  }

  /**
   * Simple concept matching
   */
  private conceptMatches(concept: string, entityOrAttr: string): boolean {
    const normalized1 = concept.toLowerCase().trim();
    const normalized2 = entityOrAttr.toLowerCase().trim();

    return (
      normalized1.includes(normalized2) ||
      normalized2.includes(normalized1) ||
      this.levenshteinDistance(normalized1, normalized2) <= 2
    );
  }

  /**
   * Levenshtein distance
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
   * Find multiple paths and warn if ambiguous
   */
  findMultiplePaths(from: string, to: string): string[][] {
    const paths: string[][] = [];
    const visited = new Set<string>();

    const dfs = (current: string, target: string, path: string[]) => {
      if (current === target) {
        paths.push([...path]);
        return;
      }

      if (visited.has(current)) {
        return;
      }

      visited.add(current);

      const rels = this.adjacencyList.get(current) || [];
      for (const rel of rels) {
        if (!visited.has(rel.to)) {
          dfs(rel.to, target, [...path, rel.to]);
        }
      }

      visited.delete(current);
    };

    dfs(from, to, [from]);
    return paths.sort((a, b) => a.length - b.length);
  }
}
