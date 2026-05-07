#!/bin/bash

# Quick deployment script for PMWEB to AKS
# Usage: ./deploy.sh [ACR_NAME] [CLUSTER_NAME] [RESOURCE_GROUP]

set -e

# Color output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Variables
ACR_NAME=${1:-""}
CLUSTER_NAME=${2:-""}
RESOURCE_GROUP=${3:-""}

# Functions
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
    exit 1
}

print_info() {
    echo -e "${YELLOW}→ $1${NC}"
}

# Validation
if [ -z "$ACR_NAME" ] || [ -z "$CLUSTER_NAME" ] || [ -z "$RESOURCE_GROUP" ]; then
    print_error "Usage: ./deploy.sh ACR_NAME CLUSTER_NAME RESOURCE_GROUP"
fi

print_info "Starting deployment to AKS..."
print_info "ACR: $ACR_NAME"
print_info "Cluster: $CLUSTER_NAME"
print_info "Resource Group: $RESOURCE_GROUP"

# Get ACR login server
print_info "Getting ACR login server..."
ACR_LOGIN_SERVER=$(az acr show --name $ACR_NAME --resource-group $RESOURCE_GROUP --query loginServer -o tsv)
print_success "ACR Login Server: $ACR_LOGIN_SERVER"

# Login to ACR
print_info "Logging in to ACR..."
az acr login --name $ACR_NAME || print_error "Failed to login to ACR"
print_success "Logged in to ACR"

# Build and push image
print_info "Building Docker image..."
docker build -t $ACR_LOGIN_SERVER/pmweb:latest .
docker tag $ACR_LOGIN_SERVER/pmweb:latest $ACR_LOGIN_SERVER/pmweb:$(git rev-parse --short HEAD)
print_success "Docker image built"

print_info "Pushing to ACR..."
docker push $ACR_LOGIN_SERVER/pmweb:latest
docker push $ACR_LOGIN_SERVER/pmweb:$(git rev-parse --short HEAD)
print_success "Image pushed to ACR"

# Get AKS credentials
print_info "Getting AKS credentials..."
az aks get-credentials --resource-group $RESOURCE_GROUP --name $CLUSTER_NAME --overwrite-existing
print_success "Got AKS credentials"

# Update deployment manifest
print_info "Updating deployment manifest..."
sed -i "s|<YOUR_ACR_LOGIN_SERVER>|$ACR_LOGIN_SERVER|g" k8s/deployment.yaml
print_success "Deployment manifest updated"

# Deploy to AKS
print_info "Creating namespace..."
kubectl create namespace pmweb --dry-run=client -o yaml | kubectl apply -f -
print_success "Namespace ready"

print_info "Creating service account..."
kubectl apply -f k8s/serviceaccount.yaml
print_success "Service account created"

print_info "Creating configmap..."
kubectl apply -f k8s/configmap.yaml
print_success "ConfigMap created"

print_info "Deploying application..."
kubectl apply -f k8s/deployment.yaml
print_success "Deployment created"

print_info "Creating service..."
kubectl apply -f k8s/service.yaml
print_success "Service created"

print_info "Creating HPA..."
kubectl apply -f k8s/hpa.yaml
print_success "HPA created"

# Wait for rollout
print_info "Waiting for rollout to complete..."
kubectl rollout status deployment/pmweb-deployment -n pmweb --timeout=5m
print_success "Deployment ready"

# Get external IP
print_info "Getting external IP..."
EXTERNAL_IP=$(kubectl get svc pmweb-service -n pmweb -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
if [ -z "$EXTERNAL_IP" ]; then
    print_info "Waiting for external IP assignment (may take a minute)..."
    for i in {1..30}; do
        EXTERNAL_IP=$(kubectl get svc pmweb-service -n pmweb -o jsonpath='{.status.loadBalancer.ingress[0].ip}' 2>/dev/null)
        if [ -n "$EXTERNAL_IP" ]; then
            break
        fi
        sleep 2
    done
fi

if [ -n "$EXTERNAL_IP" ]; then
    print_success "Application deployed successfully!"
    echo ""
    echo "========================================"
    echo "Deployment Summary"
    echo "========================================"
    echo "Cluster: $CLUSTER_NAME"
    echo "Namespace: pmweb"
    echo "Image: $ACR_LOGIN_SERVER/pmweb:latest"
    echo "External IP: $EXTERNAL_IP"
    echo ""
    echo "Access your application at:"
    echo "http://$EXTERNAL_IP"
    echo ""
    echo "Useful commands:"
    echo "  kubectl get pods -n pmweb"
    echo "  kubectl logs -n pmweb -l app=pmweb -f"
    echo "  kubectl describe pod <pod-name> -n pmweb"
    echo "========================================"
else
    print_error "Could not get external IP. Check service status with: kubectl get svc -n pmweb"
fi
