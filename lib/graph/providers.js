// Multi-LLM provider layer with graceful OpenAI fallback.
//
// Each role prefers a designated provider but falls back to OpenAI when that
// provider's API key is absent. With only OPENAI_API_KEY set, the whole graph
// runs on GPT; adding ANTHROPIC_API_KEY / GEMINI_API_KEY lights up real
// multi-LLM with no code changes.

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions'
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini'
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-8'
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'

export const hasAnthropic = () => Boolean(process.env.ANTHROPIC_API_KEY)
export const hasGemini = () => Boolean(process.env.GEMINI_API_KEY)

// Defensive parse: models occasionally wrap JSON in prose or fences.
function parseJSON(text) {
  if (!text) return {}
  const match = text.match(/\{[\s\S]*\}/)
  try {
    return JSON.parse(match ? match[0] : text)
  } catch {
    return {}
  }
}

async function callOpenAI(prompt, maxTokens = 700) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set')

  const res = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      max_tokens: maxTokens,
      temperature: 0.5,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.error?.message || `OpenAI API error: ${res.status}`)
  }

  const data = await res.json()
  return parseJSON(data.choices?.[0]?.message?.content)
}

async function callClaude(prompt, maxTokens = 1024) {
  if (!hasAnthropic()) return callOpenAI(prompt, maxTokens)

  const { Anthropic } = await import('@anthropic-ai/sdk')
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

  const message = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    thinking: { type: 'adaptive' },
    messages: [
      {
        role: 'user',
        content: `${prompt}\n\nReturn ONLY valid JSON, no prose, no code fences.`,
      },
    ],
  })

  const textBlock = message.content.find((b) => b.type === 'text')
  return parseJSON(textBlock?.text || '')
}

async function callGemini(prompt, maxTokens = 700) {
  if (!hasGemini()) return callClaude(prompt, maxTokens)

  const { GoogleGenerativeAI } = await import('@google/generative-ai')
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  const model = genAI.getGenerativeModel({
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json' },
  })
  const result = await model.generateContent(prompt)
  return parseJSON(result.response.text())
}

const ROLES = {
  openai: callOpenAI,
  claude: callClaude,
  gemini: callGemini,
}

// Route a JSON-returning completion to the preferred provider for `role`.
export async function completeJSON({ role, prompt, maxTokens }) {
  const fn = ROLES[role] || callOpenAI
  return fn(prompt, maxTokens)
}
