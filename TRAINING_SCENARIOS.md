# Training Scenarios for Load Balancer Model Fine-Tuning

## Overview

This document details the 7 training scenarios used to fine-tune the load-balancer-sre model. Each scenario teaches the model specific decision-making patterns following the strict routing rules.

---

## Routing Rules (Training Foundation)

The model learns to follow these rules in strict priority order:

### Rule 1: AVAILABILITY (HIGHEST PRIORITY)
**Principle**: A server must be reachable to receive traffic.
- **Condition**: If a server is unreachable (network down, connection refused, timeout)
- **Action**: NEVER route to unreachable server
- **Severity**: Critical if both unreachable

### Rule 2: ERROR RATE (2nd PRIORITY)
**Principle**: Avoid servers with recent errors.
- **Condition**: If recentErrors > 0 on a server
- **Action**: STRONGLY AVOID server with errors; only choose if other is unreachable
- **Severity**: Warning if avoidable, Critical if forced

### Rule 3: LATENCY (3rd PRIORITY - High Importance)
**Principle**: User experience depends on low latency.
- **Condition**: If latency difference ≥ 200ms between servers
- **Action**: ALWAYS choose lower latency server
- **Override**: Overrides CPU considerations
- **Severity**: Warning if significant difference

### Rule 4: CPU USAGE (LOWEST PRIORITY)
**Principle**: Preserve server capacity.
- **Condition**: All other factors equal (no errors, similar latency < 200ms)
- **Action**: Choose server with lower CPU usage
- **Severity**: Info level

---

## Training Scenario #1: Clear Health Differential

### Context
The most common scenario: one server is clearly healthier than the other.

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ✅ Yes | ✅ Yes | Both available |
| CPU | 15% | 78% | A much better |
| Memory | 42% | 85% | A much better |
| Latency | 45ms | 250ms | A much better |
| Errors | 0 | 3 | A has no errors |
| RPS | 850 | 420 | A healthier load |

### Decision Logic

```
Step 1: Check Availability
  ✓ Both reachable → Continue

Step 2: Check Errors
  ✓ Server A: 0 errors
  ✗ Server B: 3 errors
  → AVOID Server B → Choose Server A

Final: Server A
Severity: INFO (normal situation)
```

### Teaching Value
- Teaches error avoidance
- Shows how multiple factors compound the decision
- Demonstrates typical healthy vs. degraded state

### Expected Output
```json
{
  "summary": "Server A is significantly healthier - lower CPU, latency, and no errors",
  "chosenServer": "A",
  "severity": "info",
  "recommendedFix": "Route all traffic to Server A until Server B recovers"
}
```

---

## Training Scenario #2: Server Unreachability

### Context
A server is completely down or unreachable. Tests AVAILABILITY rule (highest priority).

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ✅ Yes | ❌ No | B is down |
| Connection | OK | ECONNREFUSED | B unreachable |
| CPU | 45% | N/A | Can't measure |
| Latency | 120ms | N/A | Can't measure |
| Errors | 1 | N/A | Can't evaluate |

### Decision Logic

```
Step 1: Check Availability
  ✓ Server A: Reachable
  ✗ Server B: UNREACHABLE
  → MUST use Server A (no choice)

Final: Server A
Severity: CRITICAL (server down)
```

### Teaching Value
- Demonstrates that availability is paramount
- Shows forced failover behavior
- Teaches emergency decision-making
- Model learns: "Unreachable = do not choose"

### Expected Output
```json
{
  "summary": "Server B is unreachable - must use Server A",
  "chosenServer": "A",
  "severity": "critical",
  "recommendedFix": "Check Server B connectivity immediately and restart services"
}
```

---

## Training Scenario #3: Critical Latency Difference

### Context
The servers have no errors, similar CPU, but latency differs significantly (>200ms). Tests LATENCY rule.

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ✅ Yes | ✅ Yes | Both available |
| Latency | 80ms | 320ms | Diff = 240ms (>200ms) |
| CPU | 50% | 48% | Nearly identical |
| Memory | 60% | 58% | Nearly identical |
| Errors | 0 | 0 | Both healthy |

### Decision Logic

```
Step 1: Check Availability
  ✓ Both reachable → Continue

Step 2: Check Errors
  ✓ Both have 0 errors → Continue

Step 3: Check Latency
  ? Latency diff: |80 - 320| = 240ms
  ? Is 240 ≥ 200ms? YES
  → CHOOSE lower latency (A)
  → SKIP CPU comparison

Final: Server A
Severity: WARNING (investigate B's latency)
```

### Teaching Value
- Shows latency importance (user experience)
- Demonstrates the 200ms threshold decision point
- Teaches that latency overrides CPU
- Model learns: "Latency difference >= 200ms" = critical factor

### Expected Output
```json
{
  "summary": "Latency difference of 240ms exceeds threshold - Server A has significantly lower latency",
  "chosenServer": "A",
  "severity": "warning",
  "recommendedFix": "Investigate Server B latency spike - possible network or database issue"
}
```

---

## Training Scenario #4: CPU as Deciding Factor

### Context
Latency difference < 200ms, no errors on either server. CPU becomes the tiebreaker. Tests CPU rule (lowest priority).

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ✅ Yes | ✅ Yes | Both available |
| Latency | 95ms | 110ms | Diff = 15ms (<200ms) |
| CPU | 72% | 28% | Diff = 44% (A worse) |
| Memory | 70% | 45% | Similar pattern |
| Errors | 0 | 0 | Both healthy |

### Decision Logic

```
Step 1: Check Availability
  ✓ Both reachable → Continue

Step 2: Check Errors
  ✓ Both have 0 errors → Continue

Step 3: Check Latency
  ? Latency diff: |95 - 110| = 15ms
  ? Is 15 ≥ 200ms? NO
  → CPU is relevant → Continue

Step 4: Check CPU
  ? CPU diff: 72 vs 28
  → Choose lower CPU (B)

Final: Server B
Severity: INFO (normal load balancing)
```

### Teaching Value
- Demonstrates CPU importance at the lowest priority level
- Shows the latency < 200ms decision gate
- Teaches load distribution in balanced state
- Model learns: "CPU only matters when latency is similar"

### Expected Output
```json
{
  "summary": "Latency within acceptable range (15ms) - CPU is deciding factor. Server B has much lower CPU usage",
  "chosenServer": "B",
  "severity": "info",
  "recommendedFix": "Monitor Server A CPU usage - consider scaling or optimization"
}
```

---

## Training Scenario #5: Both Servers Healthy and Similar

### Context
Both servers are healthy with minimal differences. Tests normal, balanced load-balancing state.

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ✅ Yes | ✅ Yes | Both healthy |
| Latency | 92ms | 98ms | Diff = 6ms |
| CPU | 35% | 38% | Diff = 3% |
| Memory | 48% | 51% | Diff = 3% |
| Errors | 0 | 0 | Both stable |
| RPS | 980 | 1050 | Balanced |

### Decision Logic

```
Step 1: Check Availability
  ✓ Both reachable → Continue

Step 2: Check Errors
  ✓ Both have 0 errors → Continue

Step 3: Check Latency
  ? Latency diff: |92 - 98| = 6ms
  ? Is 6 ≥ 200ms? NO
  → CPU is relevant → Continue

Step 4: Check CPU
  ? CPU: 35 vs 38 (very close)
  → Slight preference for lower CPU (A at 35%)
  → Marginal difference, both acceptable

Final: Server A (marginal preference)
Severity: INFO (all healthy)
```

### Teaching Value
- Demonstrates "normal" operating state
- Shows how to decide in tie scenarios
- Teaches that minor differences don't change decisions much
- Model learns: "When both healthy, small differences matter little"

### Expected Output
```json
{
  "summary": "Both servers healthy with similar metrics - Server A has marginally lower latency",
  "chosenServer": "A",
  "severity": "info",
  "recommendedFix": "Continue monitoring - both servers performing well"
}
```

---

## Training Scenario #6: Error Avoidance

### Context
One server has recent errors. Tests ERROR RATE rule (2nd priority). Errors matter even when CPU is similar.

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ✅ Yes | ✅ Yes | Both available |
| Errors | 8 | 0 | A has problems |
| CPU | 55% | 40% | B actually lower |
| Latency | 150ms | 140ms | B actually better |
| Memory | 65% | 52% | B actually better |

### Decision Logic

```
Step 1: Check Availability
  ✓ Both reachable → Continue

Step 2: Check Errors
  ✓ Server A: 8 errors (PROBLEM)
  ✗ Server B: 0 errors
  → MUST AVOID A
  → B is only option → Choose B

(STOP - don't need to check latency/CPU)

Final: Server B
Severity: WARNING (A has problems)
```

### Teaching Value
- Demonstrates that errors override other factors
- Shows error avoidance is high priority
- Teaches defensive routing (don't send traffic to failing server)
- Model learns: "Errors = strong avoidance signal"

### Expected Output
```json
{
  "summary": "Server A has recent errors (8) - must avoid. Server B is healthy and reliable",
  "chosenServer": "B",
  "severity": "warning",
  "recommendedFix": "Investigate Server A errors immediately - possible application or dependency issue"
}
```

---

## Training Scenario #7: Both Unreachable (Emergency Fallback)

### Context
Extreme failure scenario: both servers unreachable. Tests fallback behavior and emergency handling.

### Metrics

| Metric | Server A | Server B | Status |
|--------|----------|----------|--------|
| Reachable | ❌ No | ❌ No | CRITICAL |
| Reason A | Timeout | Connection refused | Network down |
| CPU | N/A | N/A | Can't measure |
| Latency | N/A | N/A | Can't measure |
| Errors | N/A | N/A | Can't measure |

### Decision Logic

```
Step 1: Check Availability
  ✗ Server A: UNREACHABLE
  ✗ Server B: UNREACHABLE
  → NO CHOICE AVAILABLE

Fallback Logic:
  → Default to Server A (alphabetical fallback)
  → Set severity to CRITICAL
  → Urgent fix recommendation

Final: Server A (forced)
Severity: CRITICAL (system down)
```

### Teaching Value
- Demonstrates emergency fallback behavior
- Shows graceful degradation
- Teaches that even in failure, make a decision
- Model learns: "Choose A if both fail" and "Mark as CRITICAL"

### Expected Output
```json
{
  "summary": "Both servers unreachable - critical infrastructure failure",
  "chosenServer": "A",
  "severity": "critical",
  "recommendedFix": "IMMEDIATE: Restart all servers and check network connectivity - system is down"
}
```

---

## Summary: What the Model Learns

| Scenario | Key Learning | Rule Highlighted |
|----------|-------------|-----------------|
| 1 | Comprehensive health assessment | Multiple factors |
| 2 | Never route to unreachable servers | Availability (Rule 1) |
| 3 | Latency matters significantly | Latency (Rule 3) |
| 4 | CPU secondary to latency | CPU (Rule 4) |
| 5 | Minor differences don't matter | Stable state |
| 6 | Avoid servers with errors | Errors (Rule 2) |
| 7 | Fallback in emergencies | Critical handling |

---

## Validation Checklist

For each scenario, the model should:

- ✅ Output valid JSON format
- ✅ Choose a server (A or B)
- ✅ Provide a summary explaining why
- ✅ Set appropriate severity level
- ✅ Suggest a remediation action
- ✅ Follow routing rules precisely
- ✅ Be consistent across similar scenarios

---

## Using These Scenarios

### Training
```bash
node src/utils/finetune-cli.js generate
# Creates: training/training_examples.json
```

### Testing
```bash
node src/utils/finetune-cli.js test
# Runs scenarios 1-3 and validates output
```

### Custom Scenarios
To add more scenarios, edit `src/utils/trainingDataGenerator.js` and follow the same structure.

---

**Last Updated**: December 2025  
**Scenario Count**: 7  
**Coverage**: All routing rules + edge cases  
**Expected Accuracy**: 95%+
