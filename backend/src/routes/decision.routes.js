const express = require("express");
const router = express.Router();
const axios = require("axios");

const agentState = require("../state/agentState");
const { getAIDecision } = require("../services/aiService");
const { log } = require("../utils/logger");

// =======================================================
// GET /balance  → Poll both servers & return decision
// =======================================================
router.get("/balance", async (req, res) => {
    try {
        log("Balance endpoint called - polling both servers...");

        // Poll servers in parallel
        const [responseA, responseB] = await Promise.allSettled([
            axios.get("http://localhost:8080/health", { timeout: 5000 }),
            axios.get("https://unmordant-jubate-mariyah.ngrok-free.dev/health", {
                timeout: 5000,
                headers: { "ngrok-skip-browser-warning": "true" }
            })
        ]);

        // Default fallback metrics
        let serverA = {
            cpu: 0,
            memory: 0,
            latency: 999,
            errors: 999,
            available: false
        };

        let serverB = {
            cpu: 0,
            memory: 0,
            latency: 999,
            errors: 999,
            available: false
        };

        // ============================
        // SERVER A
        // ============================
        if (responseA.status === "fulfilled" && responseA.value.data) {
            const data = responseA.value.data;

            serverA = {
                cpu: data.metrics?.cpuLoadPercent ?? 0,
                memory: data.metrics?.memoryUsedPercent ?? 0,
                latency: data.metrics?.avgLatencyMs ?? 999,
                errors: data.metrics?.recentErrors ?? 999,
                available: data.status?.toUpperCase() !== "DOWN"
            };

            log(`Server A metrics: ${JSON.stringify(serverA)}`);
        } else {
            log("Server A unreachable");
        }

        // ============================
        // SERVER B
        // ============================
        if (responseB.status === "fulfilled" && responseB.value.data) {
            const data = responseB.value.data;

            serverB = {
                cpu: data.metrics?.cpuLoadPercent ?? 0,
                memory: data.metrics?.memoryUsedPercent ?? 0,
                latency: data.metrics?.avgLatencyMs ?? 999,
                errors: data.metrics?.recentErrors ?? 999,
                available: data.status?.toUpperCase() !== "DOWN"
            };

            log(`Server B metrics: ${JSON.stringify(serverB)}`);
        } else {
            log("Server B unreachable");
        }

        // =====================================
        // GET AI DECISION
        // =====================================
        const decision = await getAIDecision(serverA, serverB);

        log(`AI Decision: ${decision.chosenServer}`);

        return res.status(200).json({
            success: true,
            chosenServer: decision.chosenServer,
            reasoning: decision.reasoning,
            severity: decision.severity,
            confidence: decision.confidence,
            serverA,
            serverB,
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        log(`Balance endpoint error: ${err.message}`);
        return res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// =======================================================
// GET / → return internal state + AI decision
// =======================================================
router.get("/", async (req, res) => {
    try {
        const healthA = {
            reachable: agentState.serverA.reachable,
            metrics: agentState.serverA.health?.metrics || {},
            error: agentState.serverA.lastError
        };

        const healthB = {
            reachable: agentState.serverB.reachable,
            metrics: agentState.serverB.health?.metrics || {},
            error: agentState.serverB.lastError
        };

        const decision = await getAIDecision(healthA, healthB);

        return res.status(200).json({
            success: true,
            decision,
            timestamp: new Date().toISOString(),
            serverA: agentState.serverA,
            serverB: agentState.serverB
        });
    } catch (err) {
        log(`Decision endpoint error: ${err.message}`);
        return res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

// =======================================================
// POST / → Accept server metrics from n8n
// =======================================================
router.post("/", async (req, res) => {
    try {
        // Log raw request
        log("\n" + "=".repeat(80));
        log("📥 RECEIVED FROM N8N - RAW REQUEST:");
        log("=".repeat(80));
        log("Headers:", JSON.stringify(req.headers, null, 2));
        log("Body type:", typeof req.body);
        log("Body:", JSON.stringify(req.body, null, 2));
        log("=".repeat(80));

        // ensure body exists
        const body = req.body || {};

        const serverA = body.serverA || {};
        const serverB = body.serverB || {};

        log("\n" + "=".repeat(80));
        log("📥 PARSED SERVER METRICS:");
        log("=".repeat(80));
        log("SERVER A:");
        log("  reachable:", serverA.reachable);
        log("  CPU %:", serverA.metrics?.cpuLoadPercent);
        log("  Latency ms:", serverA.metrics?.avgLatencyMs);
        log("  Errors:", serverA.metrics?.recentErrors);
        log("  Memory %:", serverA.metrics?.memoryUsedPercent);
        
        log("\nSERVER B:");
        log("  reachable:", serverB.reachable);
        log("  CPU %:", serverB.metrics?.cpuLoadPercent);
        log("  Latency ms:", serverB.metrics?.avgLatencyMs);
        log("  Errors:", serverB.metrics?.recentErrors);
        log("  Memory %:", serverB.metrics?.memoryUsedPercent);
        log("=".repeat(80));

        const decision = await getAIDecision(serverA, serverB);

        const responseData = {
            success: true,
            chosenServer: decision.chosenServer,
            reasoning: decision.reasoning,
            severity: decision.severity,
            confidence: decision.confidence,
            timestamp: new Date().toISOString()
        };

        log("\n" + "=".repeat(80));
        log("📤 SENDING RESPONSE TO N8N:");
        log("=".repeat(80));
        log(JSON.stringify(responseData, null, 2));
        log("=".repeat(80) + "\n");

        return res.status(200).json(responseData);
    } catch (err) {
        log(`Decision POST endpoint error: ${err.message}`);
        return res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
