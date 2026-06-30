// LangGraph node functions for channel analysis.
//
// Each node returns a PARTIAL state slice (e.g. { filters }) — LangGraph merges
// it into the running state. The three analysis nodes each write a distinct key
// so they can run in parallel with no reducer conflict.

import { END } from '@langchain/langgraph'
import { completeJSON } from './providers.js'

// channelData from /api/channel: numeric-or-'-' counts, engagementRate "x.xx%".
function describeChannel(c) {
  const tags = Array.isArray(c.tags) ? c.tags.join(', ') : ''
  return [
    `Title: ${c.title}`,
    `Category: ${c.category || 'Uncategorized'}`,
    `Subscribers: ${c.subscriberCount}`,
    `Total views: ${c.viewCount}`,
    `Video count: ${c.videoCount}`,
    `Avg views (recent 10): ${c.avgViews}`,
    `Engagement rate: ${c.engagementRate}`,
    `Tags: ${tags || 'None'}`,
    `Description: ${(c.description || '').slice(0, 300)}`,
  ].join('\n')
}

// [Node] validateChannel — trust scoring (Claude, falls back to GPT)
export async function validateChannel(state) {
  const { channelData, lang } = state
  const prompt = `You are a YouTube channel trust evaluator.

${describeChannel(channelData)}

Assess the channel and respond in language "${lang}".
Scoring guide: 0.0-0.3 untrustworthy, 0.3-0.6 low/new, 0.6-0.8 average, 0.8-1.0 established.
Risk flags (include any that apply): spam, misleading, inactive, lowEngagement, suspicious.

Respond as JSON:
{"score": 0.0-1.0, "trusted": true|false, "flags": ["..."], "reason": "1-2 sentences"}`

  const filters = await completeJSON({ role: 'claude', prompt, maxTokens: 400 })
  if (typeof filters.score !== 'number') filters.score = 0.5
  if (typeof filters.trusted !== 'boolean') filters.trusted = filters.score >= 0.6
  if (!Array.isArray(filters.flags)) filters.flags = []
  return { filters }
}

// [Conditional] route based on trust score
export function shouldProceed(state) {
  if ((state.filters?.score ?? 0) < 0.4) return 'reject'
  return ['quickSummaryGPT', 'deepAnalysisClaude', 'categorizeGemini']
}

// [Node] quickSummaryGPT — fast overview (GPT)
export async function quickSummaryGPT(state) {
  const { channelData, lang } = state
  const prompt = `Briefly analyze this YouTube channel. Respond in language "${lang}".

${describeChannel(channelData)}

Respond as JSON:
{"summary": "one sentence", "contentType": "educational/entertainment/news/...", "targetAudience": "main viewers", "strengths": ["strength1", "strength2"]}`

  const analysisGPT = await completeJSON({ role: 'openai', prompt, maxTokens: 500 })
  return { analysisGPT }
}

// [Node] deepAnalysisClaude — strategy depth (Claude, falls back to GPT)
export async function deepAnalysisClaude(state) {
  const { channelData, lang } = state
  const prompt = `Analyze this YouTube channel's strategy in depth. Respond in language "${lang}".

${describeChannel(channelData)}

Cover: 1) channel strategy & positioning, 2) unique value proposition, 3) growth potential, 4) risks.

Respond as JSON:
{"strategy": "...", "uniqueValue": "...", "growthPotential": "high|medium|low", "risks": ["risk1", "risk2"]}`

  const analysisClaude = await completeJSON({ role: 'claude', prompt, maxTokens: 700 })
  return { analysisClaude }
}

// [Node] categorizeGemini — classification (Gemini, falls back to Claude, then GPT)
export async function categorizeGemini(state) {
  const { channelData, lang } = state
  const prompt = `Classify this YouTube channel. Respond in language "${lang}".

${describeChannel(channelData)}

Respond as JSON:
{"primaryCategory": "...", "secondaryCategories": ["..."], "contentTone": "educational|entertainment|news|...", "confidence": 0.0-1.0}`

  const analysisGemini = await completeJSON({ role: 'gemini', prompt, maxTokens: 400 })
  return { analysisGemini }
}

function buildReport(channelData, lang, filters, extra) {
  return {
    channelId: channelData.channelId || channelData.id,
    timestamp: new Date().toISOString(),
    language: lang,
    filter: filters,
    ...extra,
  }
}

// [Node] buildRejectReport — low-trust short-circuit (no LLM analysis)
export function buildRejectReport(state) {
  const { channelData, lang, filters } = state
  const report = buildReport(channelData, lang, filters, {
    analysisGPT: null,
    analysisClaude: null,
    analysisGemini: null,
    synthesisReport: {
      overallScore: Math.round((filters.score || 0) * 100),
      recommendation: 'not_recommended',
      executiveSummary: `Low channel trust (score: ${(filters.score || 0).toFixed(2)}).`,
      keyInsights: filters.flags || [],
      recommendations: ['Re-evaluate channel', 'Await content quality improvement'],
    },
  })
  return { report }
}

// [Node] synthesizeReport — combine all perspectives (Claude, falls back to GPT)
export async function synthesizeReport(state) {
  const { channelData, lang, filters, analysisGPT, analysisClaude, analysisGemini } = state
  const prompt = `Write a combined analysis report for this YouTube channel. Respond in language "${lang}".

Channel: ${channelData.title}
Trust: score ${filters.score}, flags ${(filters.flags || []).join(', ') || 'none'}
GPT analysis: ${JSON.stringify(analysisGPT)}
Claude analysis: ${JSON.stringify(analysisClaude)}
Gemini classification: ${JSON.stringify(analysisGemini)}

Respond as JSON:
{"overallScore": 0-100, "recommendation": "highly_recommended|recommended|neutral|not_recommended", "executiveSummary": "...", "keyInsights": ["..."], "recommendations": ["..."]}`

  const synthesisReport = await completeJSON({ role: 'claude', prompt, maxTokens: 900 })
  const report = buildReport(channelData, lang, filters, {
    analysisGPT,
    analysisClaude,
    analysisGemini,
    synthesisReport,
  })
  return { report }
}

export { END }
