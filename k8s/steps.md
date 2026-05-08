# Build and Deploy to AKS in pmweb namespace

# -----------build
ng build
docker build -t jivicr.azurecr.io/pmweb:latest .
docker push jivicr.azurecr.io/pmweb:latest
kubectl apply -f k8s/deployment.yaml

# -----------port forward
kubectl port-forward svc/pmwebbackend-service 8888:80 -n api
-----------------------------------------------------------------------