/**
 * Training Data Generator for Fine-Tuning Ollama Model
 * Generates diverse scenarios for load balancer decision-making
 */

const fs = require('fs');
const path = require('path');

/**
 * Generate realistic server health scenarios
 */
function generateTrainingExamples() {
  const examples = [];

  // Scenario 1: Server A is clearly healthier
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": true,
  "metrics": {
    "cpu": 15,
    "memory": 42,
    "avgLatencyMs": 45,
    "recentErrors": 0,
    "requestsPerSecond": 850
  }
}

SERVER B:
{
  "reachable": true,
  "metrics": {
    "cpu": 78,
    "memory": 85,
    "avgLatencyMs": 250,
    "recentErrors": 3,
    "requestsPerSecond": 420
  }
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Server A is significantly healthier - lower CPU, latency, and no errors",
      chosenServer: "A",
      severity: "info",
      recommendedFix: "Route all traffic to Server A until Server B recovers"
    }
  });

  // Scenario 2: Server B unreachable
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": true,
  "metrics": {
    "cpu": 45,
    "memory": 62,
    "avgLatencyMs": 120,
    "recentErrors": 1,
    "requestsPerSecond": 1200
  }
}

SERVER B:
{
  "reachable": false,
  "metrics": null,
  "error": "ECONNREFUSED"
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Server B is unreachable - must use Server A",
      chosenServer: "A",
      severity: "critical",
      recommendedFix: "Check Server B connectivity immediately and restart services"
    }
  });

  // Scenario 3: Latency difference is critical
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": true,
  "metrics": {
    "cpu": 50,
    "memory": 60,
    "avgLatencyMs": 80,
    "recentErrors": 0,
    "requestsPerSecond": 950
  }
}

SERVER B:
{
  "reachable": true,
  "metrics": {
    "cpu": 48,
    "memory": 58,
    "avgLatencyMs": 320,
    "recentErrors": 0,
    "requestsPerSecond": 920
  }
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Latency difference of 240ms exceeds threshold - Server A has significantly lower latency",
      chosenServer: "A",
      severity: "warning",
      recommendedFix: "Investigate Server B latency spike - possible network or database issue"
    }
  });

  // Scenario 4: CPU is deciding factor
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": true,
  "metrics": {
    "cpu": 72,
    "memory": 70,
    "avgLatencyMs": 95,
    "recentErrors": 0,
    "requestsPerSecond": 1100
  }
}

SERVER B:
{
  "reachable": true,
  "metrics": {
    "cpu": 28,
    "memory": 45,
    "avgLatencyMs": 110,
    "recentErrors": 0,
    "requestsPerSecond": 900
  }
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Latency within acceptable range (15ms) - CPU is deciding factor. Server B has much lower CPU usage",
      chosenServer: "B",
      severity: "info",
      recommendedFix: "Monitor Server A CPU usage - consider scaling or optimization"
    }
  });

  // Scenario 5: Both healthy, slight difference
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": true,
  "metrics": {
    "cpu": 35,
    "memory": 48,
    "avgLatencyMs": 92,
    "recentErrors": 0,
    "requestsPerSecond": 980
  }
}

SERVER B:
{
  "reachable": true,
  "metrics": {
    "cpu": 38,
    "memory": 51,
    "avgLatencyMs": 98,
    "recentErrors": 0,
    "requestsPerSecond": 1050
  }
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Both servers healthy with similar metrics - Server A has marginally lower latency",
      chosenServer: "A",
      severity: "info",
      recommendedFix: "Continue monitoring - both servers performing well"
    }
  });

  // Scenario 6: Server with errors should be avoided
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": true,
  "metrics": {
    "cpu": 55,
    "memory": 65,
    "avgLatencyMs": 150,
    "recentErrors": 8,
    "requestsPerSecond": 750
  }
}

SERVER B:
{
  "reachable": true,
  "metrics": {
    "cpu": 40,
    "memory": 52,
    "avgLatencyMs": 140,
    "recentErrors": 0,
    "requestsPerSecond": 900
  }
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Server A has recent errors (8) - must avoid. Server B is healthy and reliable",
      chosenServer: "B",
      severity: "warning",
      recommendedFix: "Investigate Server A errors immediately - possible application or dependency issue"
    }
  });

  // Scenario 7: Both unreachable (fallback)
  examples.push({
    input: `
You are an AI SRE load balancer.

SERVER A:
{
  "reachable": false,
  "metrics": null,
  "error": "Timeout"
}

SERVER B:
{
  "reachable": false,
  "metrics": null,
  "error": "Connection refused"
}

STRICT ROUTING RULES (FOLLOW EXACTLY):
1. AVAILABILITY (HIGHEST PRIORITY) - If unreachable, don't select
2. ERRORS (2nd PRIORITY) - Avoid servers with errors
3. LATENCY (3rd PRIORITY) - Choose lower latency if diff > 200ms
4. CPU (LOWEST PRIORITY) - Only if latency < 200ms and no errors

Return ONLY JSON:
{"summary": "", "chosenServer": "A" or "B", "severity": "info|warning|critical", "recommendedFix": ""}
    `.trim(),
    output: {
      summary: "Both servers unreachable - critical infrastructure failure",
      chosenServer: "A",
      severity: "critical",
      recommendedFix: "IMMEDIATE: Restart all servers and check network connectivity - system is down"
    }
  });

  return examples;
}

/**
 * Generate Ollama training file format (JSONL)
 */
function generateOllamaTrainingFile(examples) {
  const jsonlContent = examples
    .map(example => {
      return JSON.stringify({
        prompt: example.input + "\n\nResponse:",
        response: JSON.stringify(example.output),
        metadata: {
          category: "load_balancer_decision",
          difficulty: "intermediate"
        }
      });
    })
    .join('\n');

  return jsonlContent;
}

/**
 * Save training data to files
 */
function saveTrainingData() {
  const examples = generateTrainingExamples();
  const trainingDir = path.join(__dirname, '../../training');

  // Create training directory if it doesn't exist
  if (!fs.existsSync(trainingDir)) {
    fs.mkdirSync(trainingDir, { recursive: true });
  }

  // Save as JSONL for Ollama fine-tuning
  const jsonlContent = generateOllamaTrainingFile(examples);
  fs.writeFileSync(
    path.join(trainingDir, 'lb_training_data.jsonl'),
    jsonlContent,
    'utf-8'
  );

  // Save as readable JSON for documentation
  fs.writeFileSync(
    path.join(trainingDir, 'training_examples.json'),
    JSON.stringify(examples, null, 2),
    'utf-8'
  );

  console.log(`✅ Training data saved to ${trainingDir}`);
  console.log(`   - lb_training_data.jsonl (Ollama format)`);
  console.log(`   - training_examples.json (Human readable)`);
  console.log(`   - Total examples: ${examples.length}`);

  return { trainingDir, exampleCount: examples.length };
}

module.exports = {
  generateTrainingExamples,
  generateOllamaTrainingFile,
  saveTrainingData
};

// Run if executed directly
if (require.main === module) {
  saveTrainingData();
}
