# Deployment & Usage Guide

## Overview

The semantic layer is fully production-ready and can be deployed as:
1. A **standalone TypeScript library** (import in other projects)
2. A **CLI tool** for query resolution
3. A **REST API** service
4. A **microservice** component

This guide covers deployment and integration options.

---

## Local Development Setup

### Prerequisites
- Node.js 16+ 
- npm or yarn
- Git (optional)

### Installation

```bash
# Clone or navigate to directory
cd semantique_layer

# Install dependencies
npm install

# Verify installation
npm run build
npm test
```

---

## Deployment Options

### Option 1: NPM Package (Recommended for Internal Use)

#### Publish to Private Registry
```bash
# Update package.json version
npm version patch  # or minor/major

# Build before publishing
npm run build

# Publish to private npm registry
npm publish --registry https://your-private-registry.com
```

#### Use in Projects
```javascript
import { HybridSemanticLayer } from '@talan/semantic-layer';

const layer = new HybridSemanticLayer('./catalog');
const result = await layer.resolve(intent);
```

### Option 2: REST API Service

#### Create API Server
```typescript
// api.ts
import express from 'express';
import { HybridSemanticLayer } from './index';
import { StructuredIntent } from './types';

const app = express();
const port = 3000;

// Initialize semantic layer
const layer = new HybridSemanticLayer('./catalog');

app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Resolve query endpoint
app.post('/api/resolve', async (req, res) => {
  try {
    const intent: StructuredIntent = req.body;
    const result = await layer.resolve(intent);
    res.json(result);
  } catch (error) {
    res.status(400).json({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
  }
});

// Catalog introspection
app.get('/api/catalog/metrics', (req, res) => {
  res.json(layer.getAvailableMetrics());
});

app.get('/api/catalog/dimensions', (req, res) => {
  res.json(layer.getAvailableDimensions());
});

app.listen(port, () => {
  console.log(`Semantic layer API listening on port ${port}`);
});
```

#### Launch API
```bash
# Install express
npm install express

# Run API
npx ts-node api.ts
```

#### Example Request
```bash
curl -X POST http://localhost:3000/api/resolve \
  -H "Content-Type: application/json" \
  -d '{
    "raw_query": "Revenue by region",
    "action": "breakdown",
    "concepts": [
      {"label": "revenue", "role": "metric"},
      {"label": "region", "role": "dimension"}
    ]
  }'
```

### Option 3: Docker Containerization

#### Dockerfile
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source
COPY . .

# Build
RUN npm run build

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start
CMD ["node", "dist/api.js"]
```

#### Build & Run
```bash
# Build image
docker build -t semantic-layer:latest .

# Run container
docker run -p 3000:3000 semantic-layer:latest

# Run with volume mount for catalogs
docker run -p 3000:3000 \
  -v $(pwd)/catalog:/app/catalog \
  semantic-layer:latest
```

#### Docker Compose (for local testing)
```yaml
# docker-compose.yml
version: '3.8'

services:
  semantic-layer:
    build: .
    ports:
      - "3000:3000"
    volumes:
      - ./catalog:/app/catalog
    environment:
      - NODE_ENV=production
    restart: unless-stopped
```

Launch:
```bash
docker-compose up -d
```

### Option 4: Kubernetes Deployment

#### k8s-deployment.yaml
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: semantic-layer
  labels:
    app: semantic-layer
spec:
  replicas: 3
  selector:
    matchLabels:
      app: semantic-layer
  template:
    metadata:
      labels:
        app: semantic-layer
    spec:
      containers:
      - name: semantic-layer
        image: your-registry/semantic-layer:1.0.0
        ports:
        - containerPort: 3000
          name: http
        env:
        - name: NODE_ENV
          value: "production"
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
        volumeMounts:
        - name: catalog
          mountPath: /app/catalog
          readOnly: true
      volumes:
      - name: catalog
        configMap:
          name: semantic-layer-catalog
---
apiVersion: v1
kind: Service
metadata:
  name: semantic-layer-service
spec:
  selector:
    app: semantic-layer
  type: LoadBalancer
  ports:
  - protocol: TCP
    port: 80
    targetPort: 3000
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: semantic-layer-catalog
data:
  metrics.yaml: |
    # Your metrics.yaml content here
  dimensions.yaml: |
    # Your dimensions.yaml content here
  entities.yaml: |
    # Your entities.yaml content here
```

Deploy:
```bash
kubectl apply -f k8s-deployment.yaml
```

---

## CI/CD Integration

### GitHub Actions

```yaml
# .github/workflows/test-and-build.yml
name: Test & Build

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node
      uses: actions/setup-node@v3
      with:
        node-version: '18'
    
    - name: Install dependencies
      run: npm ci
    
    - name: Lint
      run: npm run lint
    
    - name: Test
      run: npm test
    
    - name: Coverage
      run: npm run test:coverage
    
    - name: Build
      run: npm run build
    
    - name: Upload coverage
      uses: codecov/codecov-action@v3
      with:
        files: ./coverage/lcov.info
```

---

## Environment Configuration

### Environment Variables
```bash
# .env
NODE_ENV=production
LOG_LEVEL=info
CATALOG_PATH=./catalog
CACHE_ENABLED=true
CACHE_TTL=3600
```

### Configuration Files
```typescript
// config.ts
export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
  catalogPath: process.env.CATALOG_PATH || './catalog',
  cacheEnabled: process.env.CACHE_ENABLED === 'true',
  cacheTTL: parseInt(process.env.CACHE_TTL || '3600'),
};
```

---

## Monitoring & Logging

### Add Logging
```typescript
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

export default logger;
```

### Metrics Collection
```typescript
import * as promClient from 'prom-client';

const resolutionDuration = new promClient.Histogram({
  name: 'semantic_layer_resolution_duration_seconds',
  help: 'Resolution time in seconds',
  buckets: [0.01, 0.05, 0.1, 0.5, 1]
});

const resolutionCounter = new promClient.Counter({
  name: 'semantic_layer_resolutions_total',
  help: 'Total resolutions by strategy',
  labelNames: ['strategy']
});
```

---

## Performance Tuning

### Caching Strategy
```typescript
// Add Redis caching
import Redis from 'redis';

const redis = Redis.createClient();
const CACHE_TTL = 3600; // 1 hour

const cachedResolve = async (intent: StructuredIntent) => {
  const key = JSON.stringify(intent);
  const cached = await redis.get(key);
  
  if (cached) {
    return JSON.parse(cached);
  }
  
  const result = await layer.resolve(intent);
  await redis.setex(key, CACHE_TTL, JSON.stringify(result));
  
  return result;
};
```

### Load Balancing
- Deploy multiple instances behind load balancer
- Use sticky sessions for state (if needed)
- Scale horizontally based on query volume

---

## Updating Catalogs

### Hot Reload (No Restart)
```typescript
app.post('/admin/reload-catalogs', async (req, res) => {
  try {
    await layer.reloadCatalogs();
    res.json({ status: 'Catalogs reloaded' });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Reload failed' });
  }
});
```

### Versioned Catalogs
```
catalog/
├── v1/
│   ├── metrics.yaml
│   ├── dimensions.yaml
│   └── entities.yaml
└── v2/
    ├── metrics.yaml
    ├── dimensions.yaml
    └── entities.yaml
```

---

## Security Considerations

### Input Validation
```typescript
import Joi from 'joi';

const intentSchema = Joi.object({
  raw_query: Joi.string().max(1000).required(),
  action: Joi.string().valid('aggregate', 'breakdown', 'compare', 'trend', 'filter', 'rank', 'correlate', 'distribute').required(),
  concepts: Joi.array().items(Joi.object({
    label: Joi.string().max(200).required(),
    role: Joi.string().required()
  })).required()
});

app.post('/api/resolve', async (req, res) => {
  const { error, value } = intentSchema.validate(req.body);
  if (error) {
    return res.status(400).json({ error: error.message });
  }
  // Process valid intent
});
```

### Rate Limiting
```typescript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});

app.use('/api/', limiter);
```

### CORS Configuration
```typescript
import cors from 'cors';

app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true
}));
```

---

## Backup & Recovery

### Backup Catalogs
```bash
#!/bin/bash
# backup.sh
BACKUP_DIR="./backups/$(date +%Y%m%d_%H%M%S)"
mkdir -p $BACKUP_DIR
cp -r catalog/* $BACKUP_DIR/
echo "Backup completed to $BACKUP_DIR"
```

### Restore from Backup
```bash
#!/bin/bash
# restore.sh
BACKUP_DATE="${1:?Please provide backup date}"
cp -r backups/$BACKUP_DATE/* catalog/
echo "Restored from $BACKUP_DATE"
```

---

## Troubleshooting Deployments

### Health Check Failing
```bash
# Check service is responding
curl http://localhost:3000/health

# Check logs
docker logs <container-id>
# or
kubectl logs <pod-name>
```

### High Memory Usage
- Reduce cache TTL
- Implement catalog pagination
- Monitor query complexity

### Slow Responses
- Check graph size (entity count)
- Profile with `--prof` flag
- Consider caching results

---

## Scaling Considerations

| Scale Level | Approach |
|------------|----------|
| < 100 QPS | Single instance + local caching |
| 100-1K QPS | Multiple instances + load balancer + Redis |
| 1K-10K QPS | Horizontal scaling + catalog sharding |
| > 10K QPS | Distributed architecture + query queuing |

---

## Support & Documentation

- Full API docs: [README.md](./README.md)
- Quick start: [QUICKSTART.md](./QUICKSTART.md)
- File index: [INDEX.md](./INDEX.md)
- Implementation details: [MANIFEST.md](./MANIFEST.md)

---

**Ready for Production Deployment** ✅


