# create cert for web.internal dns recordset
openssl req -x509 -nodes -days 365 -newkey rsa:2048 -keyout webapp.key -out webapp.crt -subj "/CN=web.internal.jivi.pvt.net"  -addext "subjectAltName = DNS:web.internal.jivi.pvt.net" 

# create kubectl secret for tls
kubectl create secret tls webapp-tls-secret --cert=webapp.crt --key=webapp.key


# pmweb from api pod

http://pmweb-service.pmweb.svc.cluster.local

https://web.internal.jivi.pvt.net

# pmwebl portforward locally

kubectl port-forward svc/pmweb-service 8080:80 -n pmweb