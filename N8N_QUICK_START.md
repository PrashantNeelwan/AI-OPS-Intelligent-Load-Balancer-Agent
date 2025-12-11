# Quick n8n Setup - Import Workflow

n8n is now running at: **http://localhost:5678**

## Step 1: Access n8n Dashboard
Open browser: http://localhost:5678

## Step 2: Import the Workflow
1. Click **"Projects"** (left sidebar)
2. Click **"Create Project"** or open default project
3. Click **"+" or "Import"**
4. Choose **"Import from file"**
5. Select: `n8n-workflow.json`
6. Click **"Import"**

## Step 3: Review & Activate
1. Workflow should load showing 8 nodes
2. Check that URLs are correct:
   - Poll Server A: `http://localhost:8080/health`
   - Poll Server B: `http://localhost:9000/health`
   - Ollama: `http://localhost:11434/api/generate`
   - Backend: `http://localhost:5000/decision`
3. Click **"Activate"** (top-right button)

## Step 4: Monitor Execution
- Watch the workflow execute
- Check "Executions" tab for logs
- Every 5 seconds, a new cycle starts
- Decisions post to your backend

## Quick Test
```bash
# In another terminal, test the backend is receiving decisions:
curl http://localhost:5000/metrics
# Should show recent decisions in the array
```

## Issues?

**"Workflow won't activate"** → Check all services running:
- Backend: `npm start` (port 5000)
- Ollama: `ollama serve` (port 11434)
- Servers A & B: Running on :8080 and :9000

**"Nodes failing"** → Click node > "Test" to see error details

**"n8n keeps asking to sign in"** → Just refresh browser, first-time setup

---

Once workflow is active and executing, you're done with n8n! Move to project report.
