#!/bin/bash

# n8n Setup Script for AI-Ops Load Balancer
# This script sets up n8n and imports the workflow

set -e

echo "🚀 AI-Ops Load Balancer - n8n Setup"
echo "====================================="
echo ""

# Check if node is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

echo "✅ Node.js found: $(node --version)"
echo ""

# Check if n8n is installed globally
if ! command -v n8n &> /dev/null; then
    echo "📦 Installing n8n globally..."
    npm install -g n8n
    echo "✅ n8n installed successfully"
else
    echo "✅ n8n is already installed: $(n8n --version)"
fi

echo ""
echo "🔍 Checking prerequisites..."
echo ""

# Check if backend is running
if curl -s http://localhost:5000/metrics > /dev/null 2>&1; then
    echo "✅ Backend is running on port 5000"
else
    echo "⚠️  Backend is not responding on port 5000"
    echo "   Start backend with: npm start (in backend directory)"
fi

# Check if Ollama is running
if curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
    echo "✅ Ollama is running on port 11434"
    
    # Check if model exists
    if curl -s http://localhost:11434/api/tags | grep -q "load-balancer-sre"; then
        echo "✅ Fine-tuned model 'load-balancer-sre' is available"
    else
        echo "⚠️  Model 'load-balancer-sre' not found. Available models:"
        curl -s http://localhost:11434/api/tags | grep -o '"name":"[^"]*"' || echo "   (none)"
    fi
else
    echo "⚠️  Ollama is not responding on port 11434"
    echo "   Start Ollama with: ollama serve"
fi

echo ""
echo "📋 Next Steps:"
echo "1. Start n8n: n8n"
echo "2. Open: http://localhost:5678"
echo "3. Import workflow: n8n-workflow.json"
echo "4. Activate workflow"
echo "5. Monitor execution in n8n dashboard"
echo ""
echo "📚 Documentation: N8N_WORKFLOW_GUIDE.md"
echo ""

# Optional: Start n8n
read -p "Start n8n now? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "🟢 Starting n8n..."
    n8n
fi
