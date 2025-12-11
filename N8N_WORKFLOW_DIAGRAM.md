# n8n Workflow Diagram - AI-Ops Load Balancer

## Visual Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        AI-OPS LOAD BALANCER WORKFLOW                        │
└─────────────────────────────────────────────────────────────────────────────┘

                              ┌──────────────────┐
                              │  Interval Trigger│
                              │    Every 5s      │
                              └────────┬─────────┘
                                       │
                    ┌──────────────────┴──────────────────┐
                    │      (Parallel Execution)          │
                    ▼                                     ▼
            ┌──────────────────┐              ┌──────────────────┐
            │ Poll Server A    │              │ Poll Server B    │
            │ /health Endpoint │              │ /health Endpoint │
            └────────┬─────────┘              └────────┬─────────┘
                     │                                 │
                     └──────────────┬──────────────────┘
                                    ▼
                          ┌────────────────────┐
                          │ Aggregate Metrics  │
                          │ (Combine responses)│
                          └────────┬───────────┘
                                   │
                    ┌──────────────▼──────────────┐
                    │  Metrics Structure:         │
                    │  {                          │
                    │    serverA: {cpu, latency}, │
                    │    serverB: {cpu, latency}  │
                    │  }                          │
                    └──────────────┬──────────────┘
                                   │
                         ┌─────────▼─────────┐
                         │   Get AI Decision │
                         │  Call Ollama LLM  │
                         │  load-balancer-sre│
                         └─────────┬─────────┘
                                   │
                  ┌────────────────▼────────────────┐
                  │  LLM Response:                  │
                  │  {                              │
                  │    chosenServer: "A",           │
                  │    reasoning: "...",            │
                  │    severity: "low"              │
                  │  }                              │
                  └────────────────┬────────────────┘
                                   │
                         ┌─────────▼──────────┐
                         │ Parse AI Response  │
                         │ Extract JSON       │
                         │ Handle errors      │
                         └─────────┬──────────┘
                                   │
                         ┌─────────▼──────────┐
                         │ Store Decision     │
                         │ POST /decision     │
                         │ Update backend     │
                         └─────────┬──────────┘
                                   │
                         ┌─────────▼──────────┐
                         │   Log Result       │
                         │ Console output     │
                         │ Audit trail        │
                         └────────────────────┘
```

## Data Flow Example

```
CYCLE 1 (t=0s)
───────────────
Trigger fires
  ↓
Server A: {cpu: 45%, latency: 120ms, status: healthy}
Server B: {cpu: 60%, latency: 85ms, status: healthy}
  ↓
Aggregate: Both metrics combined
  ↓
Ollama: "Server B has lower latency (85ms < 120ms, diff > 200ms)"
Decision: Route to Server B, severity: low
  ↓
Backend: Decision stored, history updated
  ↓
Frontend: Dashboard updates

CYCLE 2 (t=5s)
───────────────
Trigger fires again
  ↓
[Same process repeats every 5 seconds]
```

## Node Details Table

| Node | Type | Function | Timeout | Error Handling |
|------|------|----------|---------|---|
| Trigger | Interval | Execute every 5s | N/A | Continuous |
| Poll A | HTTP | GET /health from Server A | 10s | Continue on fail |
| Poll B | HTTP | GET /health from Server B | 10s | Continue on fail |
| Aggregate | JS Function | Combine metrics | Instant | Default values |
| Get AI | HTTP | POST to Ollama | 60s | Fallback decision |
| Parse | JS Function | Extract JSON | Instant | Default to A |
| Store | HTTP | POST to backend | 10s | Log error |
| Log | JS Function | Console output | Instant | Silent fail |

## Error Scenarios

```
Scenario 1: Server A Unavailable
──────────────────────────────────
Poll Server A → FAIL
  → Continue on fail = true
  → Returns null
  → Aggregate: serverA = {status: unknown}
  → Ollama: Avoids Server A due to status
  → Decision: Route to Server B
  → Status: SUCCESS (resilient)

Scenario 2: Ollama Offline
──────────────────────────
Get AI Decision → TIMEOUT
  → Fallback decision: Server A
  → Parse: Sets severity = "high"
  → Store: Records decision
  → Status: SUCCESS (degraded mode)

Scenario 3: Backend Offline
───────────────────────────
Store Decision → FAIL
  → Continue on fail = true (optional)
  → Log Result: Logs the failure
  → Status: PARTIAL (decision made, not stored)
```

## Execution Timeline (Single Cycle)

```
Time (ms)    Event
───────────  ──────────────────────────────────────
0            Trigger fires
5            Poll Server A starts
5            Poll Server B starts (parallel)
50           Poll responses received
60           Aggregate Metrics completes
65           Get AI Decision starts (Ollama call)
500          Ollama responds with decision
510          Parse AI Response completes
515          Store Decision completes
530          Log Result completes
──────────
Total: ~530ms (well under 5s cycle)
```

## Integration Points

```
n8n Workflow                Backend Service
─────────────────          ────────────────
                           
Poll A/B ─────────HTTP─────────→ /health (Servers)
                           
Aggregate ←─────JSON────────── {cpu, latency, ...}

Get AI ──────────POST────────→ Ollama /api/generate
                           
Parse ←──────LLM Response─────── load-balancer-sre
                           
Store ───────────POST────────→ Backend /decision
                           
         ←──────Confirmation──── Decision stored
                           
Log ────────────────→ Console output for monitoring
```

## Workflow Performance Metrics

```
Expected Performance (with all services healthy):
├─ Poll Latency: 50-100ms (parallel)
├─ Ollama Response: 200-800ms (first call: 1-2s)
├─ Parse & Process: <50ms
├─ Store Decision: 10-50ms
├─ Total Cycle: 300-1000ms
└─ Cycles per 5s: 5-10 decisions

Throughput: ~10 decisions/minute
Latency p99: <2 seconds
Availability: 99%+ (with graceful degradation)
```

## Retry Logic

```
Poll Failures:
  Attempt 1: Server A timeout
  → Fallback to local default (null)
  → Continue workflow
  → Mark server as "degraded"
  
Ollama Failures:
  Attempt 1: Request timeout
  → Return fallback decision (Server A)
  → Mark severity as "high"
  → Log error for investigation
  
Backend Failures:
  Attempt 1: Connection refused
  → Log decision locally
  → Continue workflow
  → Retry on next cycle
```

## State Management

```
Workflow State Progression:
──────────────────────────

Idle State
    ↓
[Trigger fires every 5s]
    ↓
Executing (Polling)
    ↓
Executing (Processing)
    ↓
Executing (Decision)
    ↓
Executing (Storage)
    ↓
Idle State
    ↓
[Repeat]

n8n Dashboard shows:
- Current state
- Execution time
- Success/failure count
- Last execution result
```

## Scalability Considerations

```
Current Configuration (1 workflow instance):
└─ 10 decisions/minute
└─ Single-threaded execution
└─ Sequential node processing

For Scale-Out:
├─ Deploy multiple n8n instances
├─ Load balance with round-robin
├─ Share decision history in database
├─ Use message queue (RabbitMQ, Kafka)
└─ Implement caching layer

For High Availability:
├─ Database persistence (PostgreSQL)
├─ Clustering across nodes
├─ Health monitoring
├─ Auto-failover
└─ Geographic redundancy
```

---

Generated for: AI-Ops Load Balancer Project
Workflow Version: 1.0
Last Updated: December 10, 2025
