#!/usr/bin/env node

/**
 * Quick Start: Fine-Tuning Setup Script
 * Automates the complete fine-tuning workflow
 */

const path = require('path');
const fs = require('fs');

console.log(`
╔════════════════════════════════════════════════════════╗
║   🚀 AI-OPS LOAD BALANCER MODEL FINE-TUNING SETUP     ║
╚════════════════════════════════════════════════════════╝
`);

const steps = [
  {
    title: '✅ PREREQUISITES',
    items: [
      '• Node.js 16+ installed',
      '• Ollama installed and running (ollama serve)',
      '• Mistral model available (ollama pull mistral)',
      '• Backend dependencies installed (npm install)'
    ]
  },
  {
    title: '🎯 QUICK START (5 minutes)',
    items: [
      '1. npm run finetune:generate    (Generate training data)',
      '2. npm run finetune:train       (Fine-tune the model)',
      '3. npm run finetune:test        (Validate results)',
      '4. Update .env with OLLAMA_MODEL=load-balancer-sre',
      '5. npm start                    (Restart backend)'
    ]
  },
  {
    title: '📚 DETAILED SETUP',
    items: [
      'See FINE_TUNING_GUIDE.md for comprehensive documentation',
      'Includes troubleshooting, advanced customization, monitoring'
    ]
  },
  {
    title: '🛠️  AVAILABLE COMMANDS',
    items: [
      'npm run finetune:generate       Generate 7 training scenarios',
      'npm run finetune:train          Fine-tune model',
      'npm run finetune:test           Test fine-tuned model',
      'npm run finetune:status         Check Ollama status',
      'npm run finetune:deploy         Deployment instructions',
      'npm run finetune:prompt         View system prompt',
      'npm run finetune:all            Run all steps'
    ]
  },
  {
    title: '📊 TRAINING DATA',
    items: [
      'After generation, check: training/training_examples.json',
      '7 realistic scenarios covering all decision patterns:',
      '  • Server A significantly healthier',
      '  • Server B completely unreachable',
      '  • Critical latency difference (>200ms)',
      '  • CPU as deciding factor',
      '  • Both servers healthy & balanced',
      '  • Server errors to avoid',
      '  • Both unreachable (failover)'
    ]
  },
  {
    title: '🔄 WORKFLOW',
    items: [
      'Training Data → Fine-Tuning → Testing → Deployment',
      'All automated via CLI commands',
      'Progressive validation at each step'
    ]
  },
  {
    title: '💾 FILE STRUCTURE',
    items: [
      'training/',
      '├── lb_training_data.jsonl     (JSONL format)',
      '├── training_examples.json     (Human readable)',
      '├── Modelfile                  (Model definition)',
      '├── load-balancer-sre.json     (Metadata)',
      '└── finetune_report.txt        (Test report)'
    ]
  }
];

steps.forEach(step => {
  console.log(`\n${step.title}`);
  console.log('═'.repeat(step.title.length));
  step.items.forEach(item => console.log(item));
});

console.log(`
╔════════════════════════════════════════════════════════╗
║           GET STARTED NOW!                            ║
╚════════════════════════════════════════════════════════╝

Run this to start fine-tuning:

    npm run finetune:all

Or follow the quick start steps above individually.

For detailed documentation:

    cat FINE_TUNING_GUIDE.md

═══════════════════════════════════════════════════════════
`);
