# PMWEB Docker & Kubernetes Deployment Guide

This guide covers setting up Docker containerization and deploying your Angular application to Azure Kubernetes Service (AKS).

## 📋 Table of Contents

1. [Docker Setup](#docker-setup)
2. [Local Testing](#local-testing)
3. [Azure Container Registry](#azure-container-registry)
4. [AKS Deployment](#aks-deployment)
5. [Configuration](#configuration)
6. [Troubleshooting](#troubleshooting)

---

## Docker Setup

### Prerequisites

- Docker Desktop installed ([download](https://www.docker.com/products/docker-desktop))
- Docker CLI configured
- Node.js 20+ installed

### Files Created

| File | Purpose |
|------|---------|
| `Dockerfile` | Multi-stage production build |
| `Dockerfile.dev` | Development environment |
| `.dockerignore` | Files to exclude from build |
| `nginx.conf` | Nginx configuration for SPA routing |
| `docker-compose.yml` | Local orchestration |

### Building the Docker Image

```bash
# Production build
docker build -t pmweb:latest .

# Development build
docker build -f Dockerfile.dev -t pmweb:dev .

# View built images
docker images | grep pmweb
```

### Running Container Locally

```bash
# Run production container
docker run -p 8080:80 pmweb:latest
# Access at: http://localhost:8080

# Run with docker-compose
docker-compose up -d
docker-compose down

# Development with compose (uses service profile)
docker-compose --profile dev up -d
```

### Container Details

- **Base Image**: `nginx:alpine` (production), `node:20-alpine` (dev)
- **Port**: 80 (nginx)
- **Health Check**: GET `/health` endpoint
- **User**: Non-root (nginx user, UID 101)
- **Security**: Read-only root filesystem

---

## Local Testing

### Quick Test

```bash
# Build and run
docker build -t pmweb:test .
docker run --name pmweb-test -p 8080:80 pmweb:test

# Test health endpoint
curl http://localhost:8080/health

# Stop container
docker stop pmweb-test
docker rm pmweb-test
```

### Multi-Stage Build Verification

```bash
# Inspect build stages
docker buildx build --target builder -t pmweb:builder .

# Check final image size
docker images pmweb
```

---

## Azure Container Registry

### Prerequisites

- Azure CLI installed ([install](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli))
- Azure subscription with ACR

### Create ACR (if needed)

```bash
# Set variables
RESOURCE_GROUP="your-resource-group"
ACR_NAME="yourregistryname"
LOCATION="eastus"

# Create resource group
az group create --name $RESOURCE_GROUP --location $LOCATION

# Create ACR
az acr create \
  --resource-group $RESOURCE_GROUP \
  --name $ACR_NAME \
  --sku Basic

# Get login server
az acr show --name $ACR_NAME --query loginServer
```

### Push to ACR

```bash
# Login to ACR
az acr login --name $ACR_NAME

# Tag image
docker tag pmweb:latest <ACR_LOGIN_SERVER>/pmweb:latest
docker tag pmweb:latest <ACR_LOGIN_SERVER>/pmweb:$(git rev-parse --short HEAD)

# Push to ACR
docker push <ACR_LOGIN_SERVER>/pmweb:latest
docker push <ACR_LOGIN_SERVER>/pmweb:$(git rev-parse --short HEAD)

# Verify
az acr repository list --name $ACR_NAME
az acr repository show-tags --name $ACR_NAME --repository pmweb
```

### ACR Authentication for AKS

```bash
# Get ACR credentials
az acr credential show --name $ACR_NAME

# Create image pull secret in Kubernetes
kubectl create secret docker-registry acr-secret \
  --docker-server=<ACR_LOGIN_SERVER> \
  --docker-username=<username> \
  --docker-password=<password> \
  --namespace pmweb
```

---

## AKS Deployment

### Prerequisites

- Azure CLI
- kubectl installed
- AKS cluster created

### Create AKS Cluster (if needed)

```bash
# Variables
CLUSTER_NAME="pmweb-cluster"
AKS_VERSION=$(az aks get-versions --location $LOCATION --query 'orchestrationSettings[0].kubernetesVersions[0]' -o tsv)

# Create cluster
az aks create \
  --resource-group $RESOURCE_GROUP \
  --name $CLUSTER_NAME \
  --node-count 3 \
  --vm-set-type VirtualMachineScaleSets \
  --load-balancer-sku standard \
  --enable-managed-identity \
  --network-plugin azure \
  --generate-ssh-keys \
  --kubernetes-version $AKS_VERSION

# Get credentials
az aks get-credentials \
  --resource-group $RESOURCE_GROUP \
  --name $CLUSTER_NAME
```

### Manual Deployment

```bash
# 1. Set correct ACR login server in deployment.yaml
sed -i "s/<YOUR_ACR_LOGIN_SERVER>/$ACR_LOGIN_SERVER/g" k8s/deployment.yaml

# 2. Create namespace
kubectl create namespace pmweb

# 3. Create image pull secret (if using private ACR)
kubectl create secret docker-registry acr-secret \
  --docker-server=<ACR_LOGIN_SERVER> \
  --docker-username=<username> \
  --docker-password=<password> \
  --namespace pmweb

# Uncomment imagePullSecrets in deployment.yaml if needed

# 4. Deploy all manifests
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/serviceaccount.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/hpa.yaml

# 5. Deploy ingress (configure domain first)
# kubectl apply -f k8s/ingress.yaml
```

### Verify Deployment

```bash
# Check namespace
kubectl get namespace pmweb

# Check deployment status
kubectl get deployments -n pmweb
kubectl describe deployment pmweb-deployment -n pmweb

# Check pods
kubectl get pods -n pmweb
kubectl logs -n pmweb -l app=pmweb --tail=100 -f

# Check service
kubectl get svc pmweb-service -n pmweb

# Get external IP
EXTERNAL_IP=$(kubectl get svc pmweb-service -n pmweb -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
echo "Access your app at: http://$EXTERNAL_IP"

# Check autoscaling
kubectl get hpa -n pmweb
kubectl get hpa pmweb-hpa -n pmweb
```

---

## Configuration

### Environment Variables

Edit `k8s/configmap.yaml`:

```yaml
data:
  AZURE_AUTH_ENABLED: "true"
  AZURE_TENANT_ID: "your-tenant-id"
  AZURE_CLIENT_ID: "your-client-id"
  AZURE_REDIRECT_URI: "https://yourdomain.com/auth/callback"
```

Update and apply:

```bash
kubectl apply -f k8s/configmap.yaml
# Optional: delete pods to pick up new config
kubectl delete pods -n pmweb -l app=pmweb
```

### Ingress Setup

For HTTPS with custom domain:

1. **Configure DNS**:
   - Point your domain to the external IP

2. **Install Ingress Controller** (if needed):
   ```bash
   # NGINX
   helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
   helm install nginx-ingress ingress-nginx/ingress-nginx \
     --namespace ingress-nginx --create-namespace

   # Or use Azure Application Gateway Ingress Controller (AGIC)
   ```

3. **Setup SSL with cert-manager**:
   ```bash
   # Install cert-manager
   kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml

   # Uncomment and configure TLS in ingress.yaml
   ```

4. **Enable Ingress**:
   ```bash
   # Edit the domain in k8s/ingress.yaml
   kubectl apply -f k8s/ingress.yaml
   ```

### Azure AD Integration

Update your Angular app's Azure config (`src/app/config/azure.config.ts`):

```typescript
export const msalConfig = {
  auth: {
    clientId: 'your-client-id',
    authority: 'https://login.microsoftonline.com/your-tenant-id',
    redirectUri: window.location.origin + '/auth/callback'
  }
};
```

The ConfigMap will pass these values to the container.

---

## GitHub Actions CI/CD

### Setup Secrets in GitHub

Go to Settings → Secrets and variables → Actions, add:

- `ACR_LOGIN_SERVER`: Your ACR login server
- `ACR_USERNAME`: ACR username
- `ACR_PASSWORD`: ACR password
- `AZURE_CLIENT_ID`: Service Principal client ID
- `AZURE_TENANT_ID`: Azure tenant ID
- `AZURE_SUBSCRIPTION_ID`: Subscription ID
- `AZURE_RESOURCE_GROUP`: Resource group name
- `AKS_CLUSTER_NAME`: AKS cluster name

### Workflows Included

**`.github/workflows/docker-build.yml`**:
- Builds and pushes Docker image to ACR
- Runs security scan with Trivy
- Runs on push to main/develop

**`.github/workflows/deploy-aks.yml`**:
- Triggers on push to main
- Updates deployment with new image
- Applies K8s manifests
- Verifies rollout

### Manual Trigger

```bash
gh workflow run deploy-aks.yml --ref main
```

---

## Scaling & Cost Optimization

### Adjust Replicas

```bash
# Change min/max replicas in k8s/hpa.yaml
kubectl autoscale deployment pmweb-deployment \
  --min=2 --max=20 --cpu-percent=70 -n pmweb
```

### Resource Limits

Edit `k8s/deployment.yaml`:

```yaml
resources:
  requests:
    cpu: 100m      # Adjust based on load testing
    memory: 128Mi
  limits:
    cpu: 500m
    memory: 512Mi
```

### Node Scaling

```bash
# Manual scale
az aks scale --resource-group $RESOURCE_GROUP \
  --name $CLUSTER_NAME --node-count 5

# Enable cluster autoscaling
az aks update --resource-group $RESOURCE_GROUP \
  --name $CLUSTER_NAME \
  --enable-cluster-autoscale --min-count 3 --max-count 10
```

---

## Troubleshooting

### Image Not Found in ACR

```bash
# Check if image exists
az acr repository list --name $ACR_NAME | grep pmweb

# Check image tags
az acr repository show-tags --name $ACR_NAME --repository pmweb

# Ensure imagePullSecrets is configured if using private ACR
```

### Pods Not Starting

```bash
# Check pod status
kubectl describe pod <pod-name> -n pmweb

# View logs
kubectl logs <pod-name> -n pmweb

# Check events
kubectl get events -n pmweb --sort-by='.lastTimestamp'
```

### Service Not Accessible

```bash
# Check service endpoint
kubectl get endpoints -n pmweb

# Port forward for testing
kubectl port-forward svc/pmweb-service 8080:80 -n pmweb
kubectl port-forward pod/pmweb-deployment-5b87cc5ff4-hhwz5 8080:8080 -n pmweb

# Access at http://localhost:8080
```

### Health Check Failing

```bash
# Test health endpoint
kubectl exec -it <pod-name> -n pmweb -- wget -O- http://localhost/health

# Increase initialDelaySeconds in deployment if container takes time to start
```

### Image Pull Errors

```bash
# Verify image pull secret
kubectl get secrets -n pmweb

# Update ACR credentials if changed
kubectl delete secret acr-secret -n pmweb
kubectl create secret docker-registry acr-secret \
  --docker-server=<ACR_LOGIN_SERVER> \
  --docker-username=<username> \
  --docker-password=<password> \
  --namespace pmweb
```

---

## Security Best Practices

✅ Implemented:
- Non-root user (nginx:101)
- Read-only root filesystem
- No privileged capabilities
- Resource limits defined
- Security context configured
- Health checks enabled

📋 Additional Recommendations:
- Use Azure Key Vault for secrets
- Enable Pod Security Policies
- Configure Network Policies
- Use Azure RBAC for access control
- Scan images with Trivy (included in CI/CD)
- Enable Container Insights monitoring

---

## Performance Tuning

### Build Optimization

The Dockerfile uses:
- Node.js Alpine (small base image)
- Multi-stage build (production image only contains nginx)
- Layer caching optimization

**Image Size**: ~20-30 MB (production)

### Nginx Configuration

- Gzip compression enabled
- Browser caching configured
- SPA routing configured (try_files)
- Health check endpoint optimized

---

## Monitoring & Logs

### Container Insights

```bash
# Enable monitoring on AKS
az aks enable-addons --addons monitoring \
  --resource-group $RESOURCE_GROUP \
  --name $CLUSTER_NAME
```

### View Logs

```bash
# Real-time logs from all pmweb pods
kubectl logs -n pmweb -l app=pmweb -f

# Previous logs (if pod restarted)
kubectl logs -n pmweb <pod-name> --previous

# Export logs
kubectl logs -n pmweb -l app=pmweb > pmweb-logs.txt
```

### Metrics

```bash
# View resource usage
kubectl top nodes
kubectl top pods -n pmweb

# HPA metrics
kubectl get hpa pmweb-hpa -n pmweb --watch
```

---

## Next Steps

1. ✅ Build and test Docker image locally
2. ✅ Push to ACR
3. ✅ Deploy to AKS cluster
4. ✅ Configure custom domain and SSL
5. ✅ Setup GitHub Actions CI/CD
6. ✅ Configure monitoring and alerts
7. ✅ Load test and optimize resources

---

## Support

For issues or questions:
- Check Kubernetes logs: `kubectl logs -n pmweb <pod-name>`
- Check events: `kubectl get events -n pmweb`
- Review AKS cluster health in Azure Portal
- Check Docker image layers: `docker history pmweb:latest`

---

**Last Updated**: 2024
