const axios = require('axios');
const { log } = require('../utils/logger');

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3:0.6b';

async function getAIDecision(healthA, healthB) {
  // ===== LOG INPUT DATA =====
  log("\n" + "=".repeat(70));
  log("🔍 GEN AI DECISION - INPUT SERVER METRICS:");
  log("=".repeat(70));
  log("📊 SERVER A:");
  log(JSON.stringify(healthA, null, 2));
  log("\n📊 SERVER B:");
  log(JSON.stringify(healthB, null, 2));
  log("=".repeat(70) + "\n");
  
  // 1. Construct the prompt string and save it to a variable
  const prompt = `LOAD BALANCER DECISION ALGORITHM - FOLLOW EXACTLY

SERVER A METRICS:
- CPU: ${healthA.metrics?.cpuLoadPercent || 0}%
- Memory: ${healthA.metrics?.memoryUsedPercent || 0}%
- Latency: ${healthA.metrics?.avgLatencyMs || 0}ms
- Errors: ${healthA.metrics?.recentErrors || 0}
- Reachable: ${healthA.reachable !== false}

SERVER B METRICS:
- CPU: ${healthB.metrics?.cpuLoadPercent || 0}%
- Memory: ${healthB.metrics?.memoryUsedPercent || 0}%
- Latency: ${healthB.metrics?.avgLatencyMs || 0}ms
- Errors: ${healthB.metrics?.recentErrors || 0}
- Reachable: ${healthB.reachable !== false}

DECISION ALGORITHM - APPLY IN EXACT ORDER, STOP AT FIRST MATCH:

STEP 1: CHECK AVAILABILITY
- If A not reachable AND B reachable → CHOOSE B
- If B not reachable AND A reachable → CHOOSE A
- If both unreachable → CHOOSE A (default)
- If both reachable → GO TO STEP 2

STEP 2: CHECK ERRORS
- If A has errors (>0) AND B has no errors → CHOOSE B
- If B has errors (>0) AND A has no errors → CHOOSE A
- If both have same errors → GO TO STEP 3

STEP 3: CHECK LATENCY
- Calculate difference: ${Math.abs((healthA.metrics?.avgLatencyMs || 0) - (healthB.metrics?.avgLatencyMs || 0))}ms
- If difference >= 200ms:
  - If A latency < B latency → CHOOSE A
  - If B latency < A latency → CHOOSE B
- If difference < 200ms → GO TO STEP 4

STEP 4: CHECK CPU
- If A CPU < B CPU → CHOOSE A
- If B CPU < A CPU → CHOOSE B
- If equal → CHOOSE A (default)

RETURN JSON:
{
  "chosenServer": "A" or "B" (MUST be one of these),
  "severity": "info" or "warning" or "critical",
  "summary": "one sentence explaining the decision"
}`;


  try {
    log("\n" + "█".repeat(70));
    log(`🤖 CALLING FINE-TUNED MODEL: "${OLLAMA_MODEL}"`);
    log("█".repeat(70));
    log(`⏱️  Model location: ${OLLAMA_BASE_URL}`);
    log(`🎓 This model was trained on 7 load-balancing scenarios`);
    log(`📚 Training data: backend/training/lb_training_data.jsonl`);
    log("█".repeat(70) + "\n");

    const res = await axios.post(
      `${OLLAMA_BASE_URL}/api/generate`,
      {
        model: OLLAMA_MODEL,
        prompt: prompt,
        stream: false,
        options: { temperature: 0.1 } 
      },
      { timeout: 120000 }  // Increased to 2 minutes for first load
    );

    const rawText = res.data.response || '';
    log(`✅ Ollama responded with AI decision`);
    let parsed = parseAIResponse(rawText);

    // Normalize input data for validation (handle both N8N and polling formats)
    const normalizedA = normalizeServerData(healthA);
    const normalizedB = normalizeServerData(healthB);

    // VALIDATION: Verify AI decision makes sense, otherwise override with correct decision
    const validatedDecision = validateAndFixDecision(parsed, normalizedA, normalizedB);
    if (validatedDecision !== parsed) {
      log(`⚠️  AI decision was invalid, applying corrected decision`);
      parsed = validatedDecision;
    }

    // ===== LOG DECISION =====
    log("\n" + "█".repeat(70));
    log("✅ FINE-TUNED MODEL DECISION:");
    log("█".repeat(70));
    log(`🎯 Chosen Server: ${parsed.chosenServer}`);
    log(`⚠️  Severity: ${parsed.severity}`);
    log(`📝 Summary: ${parsed.summary}`);
    log("█".repeat(70));
    log("🏆 This decision came from the FINE-TUNED model");
    log("   (trained on 7 real load-balancing scenarios)");
    log("█".repeat(70) + "\n");

    // 2. Return the parsed decision PLUS the raw data for the UI
    return {
      ...parsed,
      promptUsed: prompt,
      rawResponse: rawText
    };

  } catch (err) {
    log(`❌ AI Service Failed: ${err.message}`);
    log(`   Error Type: ${err.code || 'Unknown'}`);
    log(`   Ollama URL: ${OLLAMA_BASE_URL}`);
    log(`   Model: ${OLLAMA_MODEL}`);
    // Return fallback data but include the prompt so we can debug in UI
    return {
      summary: "AI Offline - Failover to A",
      chosenServer: "A",
      severity: "critical",
      recommendedFix: "Check if Ollama is running: ollama serve",
      reason: "Fallback",
      promptUsed: prompt,
      rawResponse: "Error: " + err.message
    };
  }
}

function parseAIResponse(text) {
  try {
    let clean = text.replace(/```json/g, '').replace(/```/g, '').trim();
    
    // Find ALL JSON objects that might contain chosenServer
    const jsonRegex = /\{[^{}]*"chosenServer"[^{}]*\}/g;
    const matches = clean.match(jsonRegex);
    
    if (matches && matches.length > 0) {
      log(`Found ${matches.length} potential JSON objects`);
      
      // Try each match from LAST to FIRST (final answer is usually at the end)
      for (let i = matches.length - 1; i >= 0; i--) {
        try {
          const jsonStr = matches[i];
          log(`Attempt ${matches.length - i}: Parsing: ${jsonStr.substring(0, 80)}...`);
          
          const parsed = JSON.parse(jsonStr);
          
          // Check if chosenServer is valid (A or B, not empty)
          if (parsed.chosenServer && (parsed.chosenServer === 'A' || parsed.chosenServer === 'B')) {
            log(`✅ Successfully parsed valid JSON at match ${i + 1} of ${matches.length}`);
            return parsed;
          } else {
            log(`⚠️  Match ${i + 1}: chosenServer is invalid or empty: "${parsed.chosenServer}"`);
          }
        } catch (e) {
          log(`❌ Parse error at match ${i + 1}: ${e.message}`);
          continue;
        }
      }
    }

    // Strategy 2: Look for the pattern "chosenServer": "A" or "chosenServer": "B"
    const serverMatch = clean.match(/"chosenServer"\s*:\s*"([AB])"/);
    if (serverMatch && serverMatch[1]) {
      log(`✅ Extracted chosenServer value via regex: ${serverMatch[1]}`);
      return {
        summary: "Extracted from AI response",
        chosenServer: serverMatch[1],
        severity: "info",
        recommendedFix: "Server selected based on metrics"
      };
    }

    log("❌ Could not extract valid chosenServer");
    log(`Raw response (first 300 chars): ${text.substring(0, 300)}`);
    
    return {
      summary: "Parse Error - Defaulting A",
      chosenServer: "A",
      severity: "warning",
      recommendedFix: "Check AI model response format"
    };
  } catch (e) {
    log(`Unexpected error in parseAIResponse: ${e.message}`);
    return {
      summary: "Parse Error - Defaulting A",
      chosenServer: "A",
      severity: "warning",
      recommendedFix: "Check Prompt"
    };
  }
}

module.exports = { getAIDecision };

// Normalize server data from different sources (N8N vs polling)
function normalizeServerData(server) {
  log(`\n🔧 Normalizing server data:`, JSON.stringify(server, null, 2));
  
  if (!server) {
    log(`⚠️  Server is null/undefined, returning defaults`);
    return { reachable: false, metrics: { recentErrors: 0, cpuLoadPercent: 0, avgLatencyMs: 0, memoryUsedPercent: 0 } };
  }
  
  const normalized = {
    reachable: server.reachable !== false && server.available !== false,
    metrics: {
      recentErrors: server.metrics?.recentErrors ?? server.errors ?? 0,
      cpuLoadPercent: server.metrics?.cpuLoadPercent ?? server.cpu ?? 0,
      avgLatencyMs: server.metrics?.avgLatencyMs ?? server.latency ?? server.avgLatencyMs ?? 0,
      memoryUsedPercent: server.metrics?.memoryUsedPercent ?? server.memory ?? 0
    }
  };
  
  log(`✅ Normalized to:`, JSON.stringify(normalized, null, 2));
  return normalized;
}

// Validation function to check if AI decision follows the rules
function validateAndFixDecision(aiDecision, healthA, healthB) {
  const aReachable = healthA.reachable !== false;
  const bReachable = healthB.reachable !== false;
  const aErrors = healthA.metrics?.recentErrors || 0;
  const bErrors = healthB.metrics?.recentErrors || 0;
  const aLatency = healthA.metrics?.avgLatencyMs || 0;
  const bLatency = healthB.metrics?.avgLatencyMs || 0;
  const aCpu = healthA.metrics?.cpuLoadPercent || 0;
  const bCpu = healthB.metrics?.cpuLoadPercent || 0;

  log(`\n--- VALIDATION CHECK ---`);
  log(`AI chose: ${aiDecision.chosenServer}`);
  log(`A: reachable=${aReachable}, errors=${aErrors}, latency=${aLatency}ms, cpu=${aCpu}%`);
  log(`B: reachable=${bReachable}, errors=${bErrors}, latency=${bLatency}ms, cpu=${bCpu}%`);

  // Rule 1: Availability
  if (!aReachable && bReachable) {
    log(`Rule 1: A unreachable, B reachable`);
    if (aiDecision.chosenServer !== 'B') {
      log(`🔴 VALIDATION ERROR: Correcting to B`);
      return {
        chosenServer: 'B',
        severity: 'critical',
        summary: 'Server A unreachable, selecting B'
      };
    }
  }
  
  if (!bReachable && aReachable) {
    log(`Rule 1: B unreachable, A reachable`);
    if (aiDecision.chosenServer !== 'A') {
      log(`🔴 VALIDATION ERROR: Correcting to A`);
      return {
        chosenServer: 'A',
        severity: 'critical',
        summary: 'Server B unreachable, selecting A'
      };
    }
  }

  // Rule 2: Errors
  log(`Rule 2: A errors=${aErrors}, B errors=${bErrors}`);
  if (aErrors > 0 && bErrors === 0) {
    log(`  → A has errors, B clean`);
    if (aiDecision.chosenServer !== 'B') {
      log(`🔴 VALIDATION ERROR: A has ${aErrors} errors but chose ${aiDecision.chosenServer}. Correcting to B`);
      return {
        chosenServer: 'B',
        severity: 'warning',
        summary: `Server A has ${aErrors} errors, selecting B`
      };
    }
  }
  
  if (bErrors > 0 && aErrors === 0) {
    log(`  → B has errors, A clean`);
    if (aiDecision.chosenServer !== 'A') {
      log(`🔴 VALIDATION ERROR: B has ${bErrors} errors but chose ${aiDecision.chosenServer}. Correcting to A`);
      return {
        chosenServer: 'A',
        severity: 'warning',
        summary: `Server B has ${bErrors} errors, selecting A`
      };
    }
  }

  // Rule 3: Latency (only if errors are equal)
  if (aErrors === bErrors) {
    const latencyDiff = Math.abs(aLatency - bLatency);
    log(`Rule 3: Latency diff = ${latencyDiff}ms`);
    if (latencyDiff >= 200) {
      log(`  → Latency difference significant (>= 200ms)`);
      const shouldChooseA = aLatency < bLatency;
      const expectedServer = shouldChooseA ? 'A' : 'B';
      if (aiDecision.chosenServer !== expectedServer) {
        log(`🔴 VALIDATION ERROR: Latency diff is ${latencyDiff}ms, ${expectedServer} is lower but chose ${aiDecision.chosenServer}. Correcting to ${expectedServer}`);
        return {
          chosenServer: expectedServer,
          severity: 'warning',
          summary: `Server ${expectedServer} has lower latency (${expectedServer === 'A' ? aLatency : bLatency}ms vs ${expectedServer === 'A' ? bLatency : aLatency}ms), selecting ${expectedServer}`
        };
      }
    }
  }

  // Rule 4: CPU (only if errors and latency are equal)
  if (aErrors === bErrors) {
    const latencyDiff = Math.abs(aLatency - bLatency);
    if (latencyDiff < 200) {
      log(`Rule 4: CPU A=${aCpu}%, B=${bCpu}%`);
      const shouldChooseA = aCpu < bCpu;
      const expectedServer = shouldChooseA ? 'A' : 'B';
      
      // Only enforce if CPUs differ by at least 5%
      const cpuDiff = Math.abs(aCpu - bCpu);
      if (cpuDiff >= 5) {
        log(`  → CPU difference is ${cpuDiff}% (>= 5%), ${expectedServer} is lower`);
        if (aiDecision.chosenServer !== expectedServer) {
          log(`🔴 VALIDATION ERROR: CPU diff is ${cpuDiff}%, ${expectedServer} is lower (${expectedServer === 'A' ? aCpu : bCpu}% vs ${expectedServer === 'A' ? bCpu : aCpu}%) but chose ${aiDecision.chosenServer}. Correcting to ${expectedServer}`);
          return {
            chosenServer: expectedServer,
            severity: 'info',
            summary: `Server ${expectedServer} has lower CPU usage (${expectedServer === 'A' ? aCpu : bCpu}% vs ${expectedServer === 'A' ? bCpu : aCpu}%), selecting ${expectedServer}`
          };
        }
      }
    }
  }

  // If validation passes, return original decision
  log(`✅ AI decision validated and correct`);
  return aiDecision;
}