import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

test('application source contains no AI provider or dispatch integration and no backend launch script', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)))
  assert.equal(pkg.scripts['ai:server'], undefined)
  assert.equal(Object.keys(pkg.dependencies).some(name => /openai|anthropic|generative-ai/i.test(name)), false)
  const root = new URL('../', import.meta.url)
  for (const removed of ['src/lib/assistantClient.js','src/lib/assistantPayload.js','server/assistant.mjs','server/index.mjs','scripts/configure-ai-key.ps1','scripts/check-ai-config.mjs']) assert.equal(fs.existsSync(new URL(removed, root)), false, removed)
  function inspect(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) inspect(file)
      else if (/\.(jsx?|mjs|cjs)$/.test(file)) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|\/api\/assistant|beginAssistant|finishAssistant|OPENAI_API_KEY|VITE_AI_ENABLED/, file)
    }
  }
  inspect(fileURLToPath(new URL('../src', import.meta.url)))
})
