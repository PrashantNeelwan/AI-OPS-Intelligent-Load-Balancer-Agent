#!/usr/bin/env node

/**
 * Fine-Tuning CLI Tool
 * Manages the complete fine-tuning workflow for the load-balancer model
 * 
 * Usage:
 *   node finetune-cli.js generate    - Generate training data
 *   node finetune-cli.js train       - Start fine-tuning
 *   node finetune-cli.js test        - Test the model
 *   node finetune-cli.js status      - Check model status
 *   node finetune-cli.js deploy      - Deploy fine-tuned model
 */

const path = require('path');
const fs = require('fs');
const { log } = require('./logger');
const { saveTrainingData, generateTrainingExamples } = require('./trainingDataGenerator');
const {
  checkOllamaHealth,
  listAvailableModels,
  finetuneModel,
  testModel,
  generateReport,
  getOptimizedSystemPrompt,
  BASE_MODEL,
  FINE_TUNED_MODEL
} = require('./fineTuning');

const COMMANDS = {
  GENERATE: 'generate',
  TRAIN: 'train',
  TEST: 'test',
  STATUS: 'status',
  DEPLOY: 'deploy',
  PROMPT: 'prompt'
};

/**
 * Display usage information
 */
function showUsage() {
  console.log(`
╔════════════════════════════════════════════════════════╗
║   AI-OPS Agent: Load Balancer Model Fine-Tuning CLI   ║
╚════════════════════════════════════════════════════════╝

USAGE:
  node finetune-cli.js <command> [options]

COMMANDS:
  generate    Generate training data from example scenarios
  train       Start the fine-tuning process
  test        Test the fine-tuned model
  status      Check Ollama health and available models
  deploy      Deploy fine-tuned model (instructions)
  prompt      Display optimized system prompt

EXAMPLES:
  node finetune-cli.js generate
  node finetune-cli.js train
  node finetune-cli.js test
  node finetune-cli.js status
  node finetune-cli.js prompt

WORKFLOW:
  1. finetune-cli.js generate  (Create training data)
  2. finetune-cli.js train     (Fine-tune the model)
  3. finetune-cli.js test      (Validate results)
  4. finetune-cli.js status    (Check deployment)
  5. Update .env with FINE_TUNED_MODEL
  6. Restart backend service

═══════════════════════════════════════════════════════════
  `);
}

/**
 * Generate command handler
 */
async function handleGenerate() {
  console.log('📚 Generating training data...\n');
  try {
    const result = saveTrainingData();
    console.log(`\n✅ Successfully generated ${result.exampleCount} training examples`);
    console.log(`📁 Location: ${result.trainingDir}`);
    
    // Show sample
    const examples = generateTrainingExamples();
    console.log(`\n📋 Sample Scenarios:`);
    console.log(`   1. Server A significantly healthier`);
    console.log(`   2. Server B completely unreachable`);
    console.log(`   3. Latency difference critical (> 200ms)`);
    console.log(`   4. CPU is the deciding factor`);
    console.log(`   5. Both servers healthy and balanced`);
    console.log(`   6. Server errors should be avoided`);
    console.log(`   7. Both servers unreachable (failover)`);
  } catch (err) {
    console.error(`❌ Error generating training data: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Train command handler
 */
async function handleTrain() {
  console.log('🔧 Starting fine-tuning process...\n');
  try {
    const trainingDataPath = path.join(__dirname, '../../training/lb_training_data.jsonl');
    
    if (!fs.existsSync(trainingDataPath)) {
      console.log('⚠️  Training data not found. Generating...');
      saveTrainingData();
    }

    const result = await finetuneModel(trainingDataPath);
    
    if (result.success) {
      console.log(`\n✅ Fine-tuning completed successfully!`);
      console.log(`\n📊 Model Details:`);
      console.log(`   - Model: ${result.model}`);
      console.log(`   - Base: ${result.baseModel}`);
      console.log(`   - Training Data: ${result.config.trainingDataCount} examples`);
      console.log(`\n🚀 Next steps:`);
      console.log(`   1. Update .env: FINE_TUNED_MODEL=${result.model}`);
      console.log(`   2. Test with: node finetune-cli.js test`);
      console.log(`   3. Deploy with: node finetune-cli.js deploy`);
    } else {
      console.error(`❌ Fine-tuning failed: ${result.error}`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`❌ Error during training: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Test command handler
 */
async function handleTest() {
  console.log('🧪 Testing fine-tuned model...\n');
  try {
    // Sample test cases
    const testCases = [
      {
        name: 'Scenario 1: Server A Healthier',
        input: `SERVER A: CPU=15, Latency=45ms, Errors=0\nSERVER B: CPU=78, Latency=250ms, Errors=3\nChoose server:`,
        expected: { chosenServer: 'A' }
      },
      {
        name: 'Scenario 2: Server B Unreachable',
        input: `SERVER A: CPU=45, Latency=120ms, Errors=1\nSERVER B: UNREACHABLE\nChoose server:`,
        expected: { chosenServer: 'A' }
      },
      {
        name: 'Scenario 3: Latency Difference Critical',
        input: `SERVER A: CPU=50, Latency=80ms, Errors=0\nSERVER B: CPU=48, Latency=320ms, Errors=0\nChoose server:`,
        expected: { chosenServer: 'A' }
      }
    ];

    const results = await testModel(testCases);
    const report = generateReport(results);
    console.log(report);

    // Save report
    const reportPath = path.join(__dirname, '../../training/finetune_report.txt');
    fs.writeFileSync(reportPath, report, 'utf-8');
    console.log(`📄 Report saved to: ${reportPath}`);
  } catch (err) {
    console.error(`❌ Error during testing: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Status command handler
 */
async function handleStatus() {
  console.log('🔍 Checking Ollama status...\n');
  try {
    const health = await checkOllamaHealth();
    
    if (health.healthy) {
      console.log(`✅ Ollama is running and healthy\n`);
      
      const models = await listAvailableModels();
      console.log(`📦 Available Models (${models.length}):`);
      models.forEach(model => {
        const isFinetuned = model.name.includes(FINE_TUNED_MODEL);
        const marker = isFinetuned ? '⭐' : '  ';
        console.log(`   ${marker} ${model.name}`);
      });

      console.log(`\n🎯 Current Configuration:`);
      console.log(`   - Base Model: ${BASE_MODEL}`);
      console.log(`   - Fine-Tuned Model: ${FINE_TUNED_MODEL}`);
    } else {
      console.error(`❌ Ollama is not accessible`);
      console.log(`\n💡 Make sure Ollama is running:`);
      console.log(`   Windows: ollama serve`);
      console.log(`   macOS: open ~/Applications/Ollama.app`);
      console.log(`   Linux: ollama serve`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`❌ Error checking status: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Deploy command handler
 */
async function handleDeploy() {
  console.log(`\n╔════════════════════════════════════════════╗`);
  console.log(`║  DEPLOYMENT INSTRUCTIONS FOR FINE-TUNED    ║`);
  console.log(`║           LOAD BALANCER MODEL              ║`);
  console.log(`╚════════════════════════════════════════════╝\n`);

  console.log(`STEP 1: Update Environment Variables`);
  console.log(`─────────────────────────────────────`);
  console.log(`Edit .env file and update:`);
  console.log(`\n  FINE_TUNED_MODEL=${FINE_TUNED_MODEL}`);
  console.log(`  OLLAMA_MODEL=${FINE_TUNED_MODEL}\n`);

  console.log(`STEP 2: Deploy Fine-Tuned Model`);
  console.log(`──────────────────────────────`);
  console.log(`Run in your Ollama directory or terminal:`);
  console.log(`\n  ollama pull ${BASE_MODEL}`);
  console.log(`  cd training/`);
  console.log(`  ollama create ${FINE_TUNED_MODEL} -f Modelfile\n`);

  console.log(`STEP 3: Verify Deployment`);
  console.log(`────────────────────────`);
  console.log(`Check if model is available:`);
  console.log(`\n  ollama list | grep ${FINE_TUNED_MODEL}\n`);

  console.log(`STEP 4: Restart Backend Service`);
  console.log(`───────────────────────────────`);
  console.log(`\n  npm restart\n`);

  console.log(`STEP 5: Test in Production`);
  console.log(`─────────────────────────`);
  console.log(`Check /decision endpoint for fine-tuned responses\n`);

  console.log(`═════════════════════════════════════════════════\n`);
}

/**
 * Prompt command handler
 */
function handlePrompt() {
  const prompt = getOptimizedSystemPrompt();
  console.log('\n╔════════════════════════════════════════════╗');
  console.log('║    OPTIMIZED SYSTEM PROMPT FOR MODEL       ║');
  console.log('╚════════════════════════════════════════════╝\n');
  console.log(prompt);
  console.log('\n═════════════════════════════════════════════════\n');
}

/**
 * Main CLI entry point
 */
async function main() {
  const command = process.argv[2];

  if (!command || command === '--help' || command === '-h') {
    showUsage();
    return;
  }

  switch (command.toLowerCase()) {
    case COMMANDS.GENERATE:
      await handleGenerate();
      break;
    case COMMANDS.TRAIN:
      await handleTrain();
      break;
    case COMMANDS.TEST:
      await handleTest();
      break;
    case COMMANDS.STATUS:
      await handleStatus();
      break;
    case COMMANDS.DEPLOY:
      await handleDeploy();
      break;
    case COMMANDS.PROMPT:
      handlePrompt();
      break;
    default:
      console.error(`❌ Unknown command: ${command}`);
      showUsage();
      process.exit(1);
  }
}

// Run
main().catch(err => {
  console.error(`Fatal error: ${err.message}`);
  process.exit(1);
});
