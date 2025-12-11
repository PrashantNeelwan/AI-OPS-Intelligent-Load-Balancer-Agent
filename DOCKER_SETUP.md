# Docker Setup for AI-Ops Load Balancer

This directory contains Docker configuration for containerizing the AI-Ops Load Balancer application.

## Files

- **backend/Dockerfile** - Multi-stage build for Node.js backend
- **frontend/Dockerfile** - Multi-stage build for React frontend with Nginx
- **frontend/nginx.conf** - Nginx configuration with API proxying
- **docker-compose.yml** - Orchestration of all services (Ollama, Backend, Frontend)
- **.dockerignore** - Excludes unnecessary files from Docker builds

## Quick Start

### Prerequisites
- Docker and Docker Compose installed
- Load-balancer-sre model created in Ollama (from fine-tuning phase)

### Build and Run

```bash
# Build all images
docker-compose build

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Access the application
# Frontend: http://localhost
# Backend: http://localhost:5000
# Ollama: http://localhost:11434

# Stop all services
docker-compose down

# Remove volumes (clean slate)
docker-compose down -v
```

## Service Details

### Ollama Service
- **Port**: 11434
- **Volume**: `ollama_data` (persists models)
- **Health Check**: Pings /api/tags every 10 seconds
- **Models**: Requires `load-balancer-sre:latest` to be pre-loaded

### Backend Service
- **Port**: 5000
- **Image**: Node.js 20 Alpine
- **Environment**: Configured via docker-compose
- **Dependencies**: Waits for Ollama health check
- **Volumes**: Maps src/ for development, training/ for models
- **Health Check**: Pings /metrics every 15 seconds

### Frontend Service
- **Port**: 80
- **Image**: Built with Node 20, served with Nginx Alpine
- **Build**: Multi-stage (build with Node, serve with Nginx)
- **Features**: SPA routing, gzip compression, API proxying to backend
- **Health Check**: Curl to / every 15 seconds

## Network

All services communicate via `ai-ops-network` bridge network:
- Frontend calls `http://backend:5000` (internally)
- Backend calls `http://ollama:11434` (internally)
- Nginx proxies `/api/` requests to backend:5000

## Environment Variables

Backend automatically receives from compose:
- `OLLAMA_BASE_URL=http://ollama:11434` (internal Docker network)
- `OLLAMA_MODEL=load-balancer-sre` (the fine-tuned model)
- `PORT=5000` (exposed to Docker network)

Modify in `docker-compose.yml` to change:
- Server URLs (currently localhost for development)
- Poll intervals
- Environment (production vs development)

## Development vs Production

**Development** (Current Setup):
- Source code volumes mounted for hot reload
- NODE_ENV=production (can change to development)
- Logs visible via `docker-compose logs`

**Production**:
- Remove volumes for backend src/ and training/
- Set NODE_ENV=production
- Use external Ollama service or add Ollama to compose with proper volume strategy
- Configure proper server URLs and security

## Troubleshooting

### Backend won't start
```bash
# Check Ollama health
curl http://localhost:11434/api/tags

# View backend logs
docker-compose logs backend

# Rebuild backend image
docker-compose build --no-cache backend
```

### Frontend shows blank page
```bash
# Rebuild frontend
docker-compose build --no-cache frontend

# Check if backend is accessible
curl http://localhost:5000/metrics
```

### Ollama model not found
```bash
# Enter Ollama container
docker exec -it ai-ops-ollama ollama list

# Recreate model
docker exec ai-ops-ollama ollama create load-balancer-sre -f /path/to/Modelfile
```

### Port conflicts
- Modify port mappings in `docker-compose.yml`
- Example: Change `"80:80"` to `"8000:80"` for frontend

## Cleanup

```bash
# Remove all containers and networks
docker-compose down

# Remove volumes as well
docker-compose down -v

# Remove built images
docker-compose down --rmi all
```

## Next Steps

After Docker is working:
1. Test end-to-end with `docker-compose up`
2. Verify frontend loads at http://localhost
3. Check backend metrics at http://localhost:5000/metrics
4. Move to cloud deployment (Azure/AWS/GCP)
5. Set up CI/CD pipeline with GitHub Actions
