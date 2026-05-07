@echo off
REM Batch script for Windows - Deploy PMWEB to AKS
REM Usage: deploy.bat ACR_NAME CLUSTER_NAME RESOURCE_GROUP
REM deploy.bat jivicr.azurecr.io jivi-dev jiviRG

setlocal enabledelayedexpansion

if "%1"=="" (
    echo Usage: deploy.bat ACR_NAME CLUSTER_NAME RESOURCE_GROUP
    exit /b 1
)

set ACR_NAME=%1
set CLUSTER_NAME=%2
set RESOURCE_GROUP=%3

echo.
echo ===============================================
echo PMWEB Deployment to AKS
echo ===============================================
echo ACR: %ACR_NAME%
echo Cluster: %CLUSTER_NAME%
echo Resource Group: %RESOURCE_GROUP%
echo.

REM Get ACR login server
echo Getting ACR login server...
for /f "usebackq delims=" %%i in (`az acr show --name %ACR_NAME% --resource-group %RESOURCE_GROUP% --query loginServer -o tsv`) do set ACR_LOGIN_SERVER=%%i
echo ACR Login Server: %ACR_LOGIN_SERVER%

REM Login to ACR
echo.
echo Logging in to ACR...
call az acr login --name %ACR_NAME%

REM Build Docker image
echo.
echo Building Docker image...
docker build -t %ACR_LOGIN_SERVER%/pmweb:latest .
for /f "usebackq delims=" %%i in (`git rev-parse --short HEAD`) do set GIT_SHA=%%i
docker tag %ACR_LOGIN_SERVER%/pmweb:latest %ACR_LOGIN_SERVER%/pmweb:%GIT_SHA%
echo Docker image built

REM Push to ACR
echo.
echo Pushing to ACR...
docker push %ACR_LOGIN_SERVER%/pmweb:latest
docker push %ACR_LOGIN_SERVER%/pmweb:%GIT_SHA%
echo Image pushed to ACR

REM Get AKS credentials
echo.
echo Getting AKS credentials...
call az aks get-credentials --resource-group %RESOURCE_GROUP% --name %CLUSTER_NAME% --overwrite-existing

REM Update deployment manifest (Windows PowerShell version)
echo.
echo Updating deployment manifest...
powershell -Command "(Get-Content k8s\deployment.yaml) -replace '<YOUR_ACR_LOGIN_SERVER>', '%ACR_LOGIN_SERVER%' | Set-Content k8s\deployment.yaml"

REM Deploy to AKS
echo.
echo Creating namespace...
call kubectl create namespace pmweb --dry-run=client -o yaml ^| kubectl apply -f -

echo Creating service account...
call kubectl apply -f k8s\serviceaccount.yaml

echo Creating configmap...
call kubectl apply -f k8s\configmap.yaml

echo Deploying application...
call kubectl apply -f k8s\deployment.yaml

echo Creating service...
call kubectl apply -f k8s\service.yaml

echo Creating HPA...
call kubectl apply -f k8s\hpa.yaml

REM Wait for rollout
echo.
echo Waiting for rollout to complete...
call kubectl rollout status deployment/pmweb-deployment -n pmweb --timeout=5m

REM Get external IP
echo.
echo Getting external IP...
for /f "usebackq delims=" %%i in (`kubectl get svc pmweb-service -n pmweb -o jsonpath="{.status.loadBalancer.ingress[0].ip}"`) do set EXTERNAL_IP=%%i

if not "!EXTERNAL_IP!"=="" (
    echo.
    echo ========================================
    echo Deployment Successful!
    echo ========================================
    echo Cluster: %CLUSTER_NAME%
    echo Namespace: pmweb
    echo Image: %ACR_LOGIN_SERVER%/pmweb:latest
    echo External IP: !EXTERNAL_IP!
    echo.
    echo Access your application at:
    echo http://!EXTERNAL_IP!
    echo.
    echo Useful commands:
    echo   kubectl get pods -n pmweb
    echo   kubectl logs -n pmweb -l app=pmweb -f
    echo   kubectl describe pod ^<pod-name^> -n pmweb
    echo ========================================
) else (
    echo.
    echo Warning: External IP not yet assigned
    echo Check status later with: kubectl get svc -n pmweb
)

endlocal
