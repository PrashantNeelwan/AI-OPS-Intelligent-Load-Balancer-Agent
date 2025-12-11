# How n8n Workflow Gets Real-Time Server Data

## 🔄 **The Data Flow**

```
Every 5 seconds:

┌─────────────────────────────────────────────────────────────┐
│ n8n WORKFLOW                                                │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. TRIGGER FIRES (every 5 seconds)                        │
│     ├─ Start time: 0s, 5s, 10s, 15s, etc.                │
│     └─ Triggers both "Poll Server A" & "Poll Server B"    │
│                                                             │
│  2. POLL SERVER A (HTTP GET)                              │
│     ├─ URL: http://localhost:8080/health                 │
│     ├─ Sends: GET request to Server A                    │
│     └─ Receives: JSON response with current metrics       │
│           {                                                 │
│             "metrics": {                                   │
│               "cpuLoadPercent": 45.2,                     │
│               "avgLatencyMs": 120,                        │
│               "recentErrors": 0                           │
│             }                                              │
│           }                                                │
│                                                             │
│  3. POLL SERVER B (HTTP GET - Parallel)                   │
│     ├─ URL: http://localhost:9000/health                 │
│     ├─ Sends: GET request to Server B                    │
│     └─ Receives: JSON response with current metrics       │
│           {                                                 │
│             "metrics": {                                   │
│               "cpuLoadPercent": 32.1,                     │
│               "avgLatencyMs": 95,                         │
│               "recentErrors": 0                           │
│             }                                              │
│           }                                                │
│                                                             │
│  4. AGGREGATE METRICS (Combine responses)                 │
│     ├─ Takes both server responses                       │
│     ├─ Extracts the "metrics" object                    │
│     └─ Creates structured data:                          │
│           {                                                 │
│             "serverA": {                                  │
│               "cpu": 45.2,        ← From Server A         │
│               "latency": 120,                             │
│               "errors": 0                                 │
│             },                                             │
│             "serverB": {                                  │
│               "cpu": 32.1,        ← From Server B         │
│               "latency": 95,                              │
│               "errors": 0                                 │
│             }                                              │
│           }                                                │
│                                                             │
│  5. GET AI DECISION (POST to Backend)                     │
│     ├─ URL: http://localhost:5000/decision               │
│     ├─ Sends: Above aggregated data to Backend          │
│     └─ Backend calls: Ollama LLM (load-balancer-sre)    │
│           AI Decision:                                     │
│           "Server B has lower latency (95ms < 120ms)"    │
│                                                             │
│  6. PARSE DECISION                                        │
│     ├─ Extracts: chosenServer = "B"                      │
│     ├─ Extracts: reasoning = "Lower latency..."          │
│     └─ Adds: timestamp                                    │
│                                                             │
│  7. LOG DECISION                                          │
│     └─ Prints to console (n8n logs visible)              │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 🌍 **The Real Servers (Where Data Comes From)**

### **Server A (Port 8080)**
```javascript
// This is a test server that responds to health checks
GET http://localhost:8080/health

Response:
{
  "metrics": {
    "cpuLoadPercent": 45.2,      // CPU at 45%
    "memoryUsedPercent": 60.1,   // Memory at 60%
    "avgLatencyMs": 120,          // Average response time: 120ms
    "recentErrors": 0,            // No recent errors
    "requestsPerSecond": 950,     // Handling 950 req/sec
    "uptimeSeconds": 3600
  },
  "status": "OK",
  "timestamp": "2025-12-11T10:30:45Z"
}
```

### **Server B (Port 9000)**
```javascript
// This is another test server
GET http://localhost:9000/health

Response:
{
  "metrics": {
    "cpuLoadPercent": 32.1,      // CPU at 32% (LOWER!)
    "memoryUsedPercent": 45.2,   // Memory at 45%
    "avgLatencyMs": 95,           // Average response time: 95ms (LOWER!)
    "recentErrors": 0,
    "requestsPerSecond": 1050,
    "uptimeSeconds": 3600
  },
  "status": "OK",
  "timestamp": "2025-12-11T10:30:45Z"
}
```

---

## 📊 **Timeline: How Data Updates Every 5 Seconds**

```
TIME    EVENT                               RESULT
──────  ────────────────────────────────    ──────────────────────
0:00s   n8n Trigger fires                   Start cycle 1
0:01s   Poll Server A & B (parallel)        Both respond in ~50ms
0:05s   Decision made: Choose Server B      Logged to console
        Reason: Lower latency
        
0:05s   n8n Trigger fires AGAIN             Start cycle 2
0:06s   Poll Server A & B (parallel)        
        SERVER A: CPU now 48% (↑)           
        SERVER B: CPU now 30% (↓)           
0:10s   Decision made: Still Choose B       Logged with new data
        Reason: Still lower latency
        
0:10s   n8n Trigger fires AGAIN             Start cycle 3
0:11s   Poll Server A & B (parallel)
        SERVER A: CPU now 72% (↑↑)          
        SERVER B: CPU now 35% (stable)      
0:15s   Decision made: Choose B              Logged
        Reason: Server A overloaded
        
0:15s   n8n Trigger fires AGAIN             Start cycle 4
... continues every 5 seconds forever
```

---

## ✅ **Key Points: Why Data is Always Fresh**

### **1. Trigger is Time-Based**
```
Every 5 seconds, the trigger fires automatically
- Not waiting for user input
- Not waiting for database
- Clock-driven: 5s, 10s, 15s, 20s, etc.
```

### **2. Poll Nodes Fetch Real-Time Data**
```
Each poll is an HTTP GET request:

When: Every 5 seconds (from trigger)
What: Requests /health endpoint
Where: localhost:8080 and localhost:9000
Result: Fresh metrics EVERY TIME
```

### **3. Servers Generate Fresh Metrics**
```
The test servers measure metrics in REAL TIME:

CPU Load:
  - Continuously monitor system CPU
  - Update when poll arrives
  - Return current % usage

Latency:
  - Measure response time for each request
  - Calculate average over last N requests
  - Return current average

Errors:
  - Track failures that occurred
  - Count recent errors
  - Return current count
```

### **4. Aggregation Always Uses Latest**
```javascript
// This code runs EVERY cycle
const aData = allItems[0].json;  // Latest from Server A
const bData = allItems[1].json;  // Latest from Server B

// Always extracts CURRENT metrics
serverAMetrics.cpu = aData.metrics.cpuLoadPercent;  // Current value
serverBMetrics.cpu = bData.metrics.cpuLoadPercent;  // Current value
```

---

## 🎯 **Visual: How It Updates**

```
Cycle 1 (t=0s to t=5s):
─────────────────────
Server A reports: CPU 45%, Latency 120ms
Server B reports: CPU 32%, Latency 95ms
Decision: Route to B (lower latency)
Action: Logged

Cycle 2 (t=5s to t=10s):
──────────────────────
Server A reports: CPU 48%, Latency 125ms (CHANGED!)
Server B reports: CPU 30%, Latency 90ms  (CHANGED!)
Decision: Route to B (still lower)
Action: Logged with NEW data

Cycle 3 (t=10s to t=15s):
──────────────────────
Server A reports: CPU 72%, Latency 200ms (CHANGED!)
Server B reports: CPU 35%, Latency 92ms  (CHANGED!)
Decision: Route to B (Server A overloaded)
Action: Logged with NEW data

... and so on every 5 seconds
```

---

## 🔗 **How Backend Monitors Real Servers**

Your backend also polls servers (independent of n8n):

```javascript
// backend/src/services/monitorService.js

async function pollOnce() {
  // 1. Fetch both servers in parallel
  const [aResult, bResult] = await Promise.all([
    fetchHealth(SERVER_A),      // Hits port 8080
    fetchHealth(SERVER_B),      // Hits port 9000
  ]);

  // 2. Update in-memory state
  agentState.serverA = aResult;
  agentState.serverB = bResult;

  // 3. Call AI for decision
  const decision = await getAIDecision(aResult, bResult);

  // 4. Store in history
  agentState.decisionHistory.push(decision);
}

// Run every POLL_INTERVAL_MS (1000ms = 1 second)
setInterval(pollOnce, POLL_INTERVAL_MS);
```

So your **backend updates every 1 second**, and **n8n updates every 5 seconds**.

---

## 📱 **Front-End Dashboard Also Updates**

```javascript
// frontend/src/App.jsx

// Fetch latest metrics and decision every 5 seconds
setInterval(async () => {
  const metrics = await axios.get('/metrics');  // From backend
  const decision = await axios.get('/decision'); // From backend
  
  // Update React state (triggers re-render)
  setServerMetrics(metrics.data);
  setDecision(decision.data);
}, 5000);
```

---

## 🏆 **Complete Picture: Three Updates Happening**

```
┌─────────────────────────────────────────────────────────────┐
│                  YOUR COMPLETE SYSTEM                      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. BACKEND (Every 1 second)                              │
│     ├─ Polls Server A/B                                  │
│     ├─ Calls AI (Ollama)                                │
│     ├─ Stores decision in memory                        │
│     └─ Provides API: /metrics, /decision                │
│                                                             │
│  2. n8n WORKFLOW (Every 5 seconds)                       │
│     ├─ Independently polls Server A/B                   │
│     ├─ Calls backend API /decision                      │
│     ├─ Logs decisions to console                        │
│     └─ Orchestrates the whole flow                      │
│                                                             │
│  3. FRONTEND DASHBOARD (Every 5 seconds)                 │
│     ├─ Fetches /metrics from backend                    │
│     ├─ Fetches /decision from backend                   │
│     ├─ Updates React components                         │
│     └─ Shows real-time visualization                    │
│                                                             │
│  All three are INDEPENDENT but polling SAME DATA          │
│  (Server A and B)                                         │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## ✨ **Answer to Your Question**

**"Why is n8n workflow updating based on server input?"**

Because:
1. **Trigger fires every 5 seconds** → starts a new workflow execution
2. **Poll nodes fetch FRESH data** from servers each time → HTTP GET requests
3. **Servers return CURRENT metrics** → CPU, latency, errors measured in real-time
4. **Aggregate processes LATEST data** → JavaScript extracts current values
5. **AI Decision uses FRESH inputs** → Makes decision based on current state
6. **Workflow repeats forever** → Continuous cycle every 5 seconds

**Result:** The workflow is always working with the most recent server metrics! 🎯

