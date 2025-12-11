# n8n Workflow Integration for AI-Ops Load Balancer

## Overview

This n8n workflow automates the AI-powered load balancing decision process, orchestrating:
1. **Parallel polling** of two servers' health metrics every 5 seconds
2. **Metric aggregation** into structured format
3. **LLM decision-making** using Ollama fine-tuned model
4. **Response parsing** and decision storage
5. **Audit logging** for monitoring

## Workflow Architecture

```
Trigger (5s interval)
    ↓
┌───────────────────────────────────┐
│  Poll Server A    │  Poll Server B │ (Parallel)
└───────────────────────────────────┘
    ↓
Aggregate Metrics
    ↓
Get AI Decision (Ollama)
    ↓
Parse AI Response
    ↓
Store Decision (Backend)
    ↓
Log Result
```

## Node-by-Node Breakdown

### 1. Trigger (n8n Interval)
- **Type**: n8n-nodes-base.interval
- **Configuration**: Every 5 seconds
- **Purpose**: Start workflow execution at regular intervals
- **Output**: Timestamp object

### 2. Poll Server A & B (HTTP Request)
- **Type**: n8n-nodes-base.httpRequest
- **Server A URL**: `http://localhost:8080/health`
- **Server B URL**: `http://localhost:9000/health`
- **Method**: GET
- **Response Format**: JSON
- **Continue on Fail**: Yes (graceful degradation)
- **Purpose**: Fetch real-time health metrics from servers
- **Expected Response**:
  ```json
  {
    "cpu": 45,
    "latency": 120,
    "errors": 2,
    "status": "healthy"
  }
  ```

### 3. Aggregate Metrics (Function)
- **Type**: n8n-nodes-base.function
- **Language**: JavaScript
- **Purpose**: Combine both server responses into structured format
- **Output Structure**:
  ```json
  {
    "serverA": {
      "cpu": 45,
      "latency": 120,
      "errors": 2,
      "status": "healthy"
    },
    "serverB": {
      "cpu": 60,
      "latency": 85,
      "errors": 0,
      "status": "healthy"
    }
  }
  ```

### 4. Get AI Decision (HTTP Request to Ollama)
- **Type**: n8n-nodes-base.httpRequest
- **URL**: `http://localhost:11434/api/generate`
- **Method**: POST
- **Model**: `load-balancer-sre` (fine-tuned model)
- **Purpose**: Send metrics to LLM and receive decision
- **Prompt Structure**:
  - Server metrics formatted clearly
  - Decision priority rules embedded
  - JSON response format specified
- **Response**: LLM reasoning in text format (contains JSON)

### 5. Parse AI Response (Function)
- **Type**: n8n-nodes-base.function
- **Language**: JavaScript
- **Purpose**: Extract JSON from LLM response text
- **Handles**:
  - Parsing embedded JSON from LLM output
  - Fallback to Server A if parsing fails
  - Error logging for debugging
- **Output**:
  ```json
  {
    "timestamp": "2025-12-10T15:30:45Z",
    "chosenServer": "A",
    "reasoning": "Server A has 15% lower latency and no errors",
    "severity": "low"
  }
  ```

### 6. Store Decision (HTTP Request to Backend)
- **Type**: n8n-nodes-base.httpRequest
- **URL**: `http://localhost:5000/decision`
- **Method**: POST
- **Purpose**: Update backend state with decision
- **Payload**: Decision details with timestamp
- **Response**: Confirmation from backend

### 7. Log Result (Function)
- **Type**: n8n-nodes-base.function
- **Language**: JavaScript
- **Purpose**: Console logging for monitoring
- **Output**: Success confirmation and decision summary

## Installation & Setup

### Prerequisites
- n8n installed (`npm install -g n8n`)
- Backend running on localhost:5000
- Ollama running on localhost:11434
- Servers A and B running and accessible

### Step 1: Install n8n
```bash
npm install -g n8n
```

### Step 2: Start n8n
```bash
n8n
# Opens at http://localhost:5678
```

### Step 3: Import Workflow
1. Open n8n dashboard: http://localhost:5678
2. Click "Import Workflow"
3. Select `n8n-workflow.json`
4. Review node configurations
5. Adjust server URLs if different from defaults

### Step 4: Configure Nodes
Verify these settings in the imported workflow:

**Server A Poll**:
- URL: `http://localhost:8080/health`

**Server B Poll**:
- URL: `http://localhost:9000/health`

**Ollama Request**:
- URL: `http://localhost:11434/api/generate`
- Model: `load-balancer-sre`

**Decision Store**:
- URL: `http://localhost:5000/decision`

### Step 5: Activate Workflow
1. Click "Activate" button (top-right)
2. Watch execution logs in real-time
3. Check console output in backend terminal

## Testing the Workflow

### Manual Test
```bash
# In n8n, click any node > "Execute"
# Or click "Test Workflow" to run entire workflow
```

### Verify Execution
1. **Check n8n logs**:
   - Each node shows execution status
   - Error details if any node fails
   
2. **Check backend logs**:
   - `/decision` endpoint should receive POST requests
   - Decision history grows in `agentState`

3. **Check frontend**:
   - Dashboard updates with new decisions
   - Decision history visible in UI

### Monitor Production
```bash
# Watch n8n execution logs
curl http://localhost:5678/api/executions?limit=100

# Check backend decision history
curl http://localhost:5000/metrics
```

## Workflow Variables & Expressions

The workflow uses n8n expressions for dynamic data:

```javascript
// Reference previous node output
$node["Poll Server A"].json.body

// Access JSON path
$node["Aggregate Metrics"].json.serverA.cpu

// Template literals in HTTP bodies
"{{ $node["Parse AI Response"].json.chosenServer }}"

// Conditionally execute nodes
{{ $json.severity === "high" ? "skip" : "run" }}
```

## Error Handling

### Server Unavailable
- **Nodes**: Poll Server A/B set "Continue on Fail" = true
- **Fallback**: Returns null/default values
- **Recovery**: Next cycle retries

### AI Decision Failure
- **Fallback**: Defaults to Server A with "high" severity
- **Logging**: Error message captured in response
- **Alert**: Severity field indicates problem

### Parse Error
- **Behavior**: Continues with fallback decision
- **Root Cause**: Usually malformed Ollama response
- **Debug**: Check LLM logs and response format

## Monitoring & Logging

### Key Metrics
- **Execution Time**: Average decision time (should be <5 seconds)
- **Success Rate**: % of successful decisions
- **Error Count**: Failed decisions per hour
- **AI Latency**: Time to get response from Ollama

### View Execution History
```bash
# In n8n dashboard
Executions > Filter by status/date
```

### Export Results
```bash
# Export execution history as CSV/JSON
Executions > Select rows > Export
```

## Extending the Workflow

### Add Notifications
- Insert **Slack** node after "Log Result"
- Send alerts for high-severity decisions
- Notify on workflow failures

### Add Conditions
- Insert **Conditional** node after "Parse AI Response"
- Route high-severity decisions differently
- Escalate to PagerDuty if critical

### Add Database Logging
- Insert **PostgreSQL** node after "Store Decision"
- Log all decisions to permanent database
- Enable historical analysis

### Add Webhooks
- Expose workflow via webhook
- Allow external systems to trigger decisions
- Return JSON response synchronously

## Performance Tuning

### Reduce Poll Interval
- Change Trigger interval from 5s to lower
- Requires testing to ensure Ollama keeps up
- Watch for rate limiting

### Parallel Processing
- Current: Polls Server A and B in parallel
- Already optimized for this workflow
- No changes needed

### Response Caching
- Add **Cache** node between "Get AI Decision" and "Parse"
- Cache decisions for identical metric combinations
- Reduce Ollama load (trade-off: stale data)

## Deployment

### Local Development
```bash
n8n start
# Workflow runs indefinitely
```

### Docker Deployment
```bash
docker run -d \
  --name n8n \
  -p 5678:5678 \
  -v ~/.n8n:/home/node/.n8n \
  n8nio/n8n
```

### Production
- Set environment variables for URLs
- Use persistent database backend
- Add authentication credentials
- Set up log aggregation
- Configure alerting

## Integration with Other Systems

### Webhook Out
Add HTTP Request nodes to notify:
- Slack channels
- PagerDuty incidents
- CloudWatch metrics
- DataDog events

### Database Integration
- PostgreSQL: Log all decisions
- MongoDB: Store decision history
- InfluxDB: Time-series metrics

### Third-Party APIs
- Grafana: Create dashboards
- Prometheus: Export metrics
- ELK Stack: Centralized logging

## Troubleshooting

### Workflow Won't Execute
1. Check trigger is active (green icon)
2. Verify backend is running on port 5000
3. Check n8n logs: `n8n logs`

### Nodes Failing
1. Click failed node > "Test"
2. Check error message
3. Verify URLs and credentials
4. Test with curl:
   ```bash
   curl http://localhost:8080/health
   curl http://localhost:11434/api/tags
   ```

### Slow Execution
1. Check Ollama response time: `curl -X POST http://localhost:11434/api/generate -d '{"model":"load-balancer-sre","prompt":"test"}'`
2. Check network latency to servers
3. Monitor system resources

### Wrong Decisions
1. Review parsing function for errors
2. Check Ollama model loaded: `ollama list`
3. Test LLM directly with sample metrics
4. Review decision reasoning in workflow execution

## Exporting the Workflow

To share or backup:

```bash
# Export current workflow
# n8n UI > Workflow > Export

# Import in another instance
# n8n UI > Workflows > Import
```

## Integration with Project Report

Include in your final report:
- Screenshot of n8n workflow diagram
- Execution statistics (avg time, success rate)
- Sample decision logs
- Performance metrics
- Error analysis

## Next Steps

1. ✅ Create workflow JSON
2. Install n8n locally
3. Import and test workflow
4. Verify all nodes executing
5. Monitor decision quality
6. Export execution logs for report
7. Screenshot workflow for documentation
