const express = require("express");
const router = express.Router();

const agentState = require("../state/agentState");
const { getAIDecision } = require("../services/aiService");
const { log } = require("../utils/logger");

router.get("/", async (req, res) => {
    try {
        // Get current server health from agent state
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

        // Get AI decision
        const decision = await getAIDecision(healthA, healthB);

        res.status(200).json({
            success: true,
            decision,
            timestamp: new Date().toISOString(),
            serverA: agentState.serverA,
            serverB: agentState.serverB
        });
    } catch (err) {
        log(`Decision endpoint error: ${err.message}`);
        res.status(500).json({
            success: false,
            error: err.message
        });
    }
});

module.exports = router;
