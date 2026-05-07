# 1. Rebuild the Docker image
docker build -t jivicr.azurecr.io/pmweb:latest .

# 2. Login to ACR
az acr login --name jivicr

# 3. Push updated image
docker push jivicr.azurecr.io/pmweb:latest

# 4. Delete old pods (they'll recreate with new image)
kubectl delete pods -n pmweb -l app=pmweb

# 5. Check status
kubectl get pods -n pmweb
kubectl logs -n pmweb -l app=pmweb --tail=30 -f

# 1. Rebuild Docker image with updated nginx.conf (port 8080)
docker build -t jivicr.azurecr.io/pmweb:latest .

# 2. Push to ACR
az acr login --name jivicr
docker push jivicr.azurecr.io/pmweb:latest

# 3. Force pod restart with new image
kubectl rollout restart deployment/pmweb-deployment -n pmweb

# 4. Check status
kubectl get pods -n pmweb -w