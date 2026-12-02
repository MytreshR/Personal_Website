# Chatbot backend (Azure Function → AI Foundry agent)

`index.html` is a static page on GitHub Pages, so it cannot hold Azure credentials.
This Function App authenticates with its own **managed identity** and forwards chat
text to the Foundry agent `Chatbot-mytreshwebsite`. No key ever reaches the browser.

```
browser (github.io)  ──POST /api/chat──▶  Function App  ──managed identity──▶  AI Foundry agent
```

## Deploy

```bash
RG=personal-site-rg
LOC=eastus
APP=mytresh-chat-api            # must be globally unique
STORAGE=mytreshchatstore        # must be globally unique, lowercase

az group create -n $RG -l $LOC
az storage account create -n $STORAGE -g $RG -l $LOC --sku Standard_LRS

az functionapp create \
  -n $APP -g $RG --storage-account $STORAGE \
  --consumption-plan-location $LOC \
  --runtime python --runtime-version 3.11 --functions-version 4 \
  --os-type Linux --assign-identity '[system]'

az functionapp config appsettings set -n $APP -g $RG --settings \
  AI_PROJECT_ENDPOINT="https://website-chatbotmytresh-resource.services.ai.azure.com/api/projects/website-chatbotmytresh" \
  AI_AGENT_NAME="Chatbot-mytreshwebsite" \
  AI_AGENT_VERSION="1" \
  ALLOWED_ORIGINS="https://mytreshravi.github.io"
```

Grant the identity access to the Foundry project (this is the step that replaces the API key):

```bash
PRINCIPAL=$(az functionapp identity show -n $APP -g $RG --query principalId -o tsv)
SCOPE=$(az cognitiveservices account show \
          -n website-chatbotmytresh-resource -g <foundry-resource-group> \
          --query id -o tsv)

az role assignment create --assignee $PRINCIPAL \
  --role "Azure AI User" --scope $SCOPE
```

Publish:

```bash
cd api
func azure functionapp publish $APP
```

## Wire up the frontend

In `index.html`, set the constant in the AI assistant block:

```js
const AI_API='https://mytresh-chat-api.azurewebsites.net/api/chat';
```

Leaving it `''` keeps the site on the built-in local answer engine. If the API is
slow, down, or over its rate limit, the page silently falls back to that engine too,
so the chatbot never shows an error to a visitor.

## Local dev

Create `api/local.settings.json` (git-ignored, never commit):

```json
{
  "IsEncrypted": false,
  "Values": {
    "FUNCTIONS_WORKER_RUNTIME": "python",
    "AzureWebJobsStorage": "UseDevelopmentStorage=true",
    "AI_PROJECT_ENDPOINT": "https://website-chatbotmytresh-resource.services.ai.azure.com/api/projects/website-chatbotmytresh",
    "AI_AGENT_NAME": "Chatbot-mytreshwebsite",
    "AI_AGENT_VERSION": "1"
  }
}
```

Then `az login` (DefaultAzureCredential picks up your CLI login locally) and `func start`.

## Notes

- The GitHub Pages workflow uploads the whole repo, so this folder is published as
  static text. It holds no secrets, but you can add a step to delete `api/` from the
  Pages artifact if you'd rather it not be visible.
- Rate limiting is per-worker and in-memory — fine for a portfolio, not for real abuse
  resistance. Azure Front Door or an APIM policy is the step up.
