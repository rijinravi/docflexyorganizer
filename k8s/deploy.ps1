#az login
az acr login --name jivicr
#ng build
docker build -t jivicr.azurecr.io/pmweb:latest .
docker push jivicr.azurecr.io/pmweb:latest

kubectl rollout restart deployment pmweb-deployment -n pmweb
kubectl rollout status deployment pmweb-deployment -n pmweb

# port forward
#kubectl port-forward svc/pmweb-service 4200:80 -n pmweb
#http://localhost:4200

