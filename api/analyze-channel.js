import { getSql } from '../lib/db/client.js'
import { errorResponse } from '../lib/api-utils.js'
import { createChannelAnalysisGraph } from '../lib/graph/index.js'

// Node serverless runtime (NOT edge): LangGraph + the Anthropic SDK are not
// Edge-safe. Vercel defaults to Node when `runtime` is unset.

const SUPPORTED_LANGS = ['en', 'ko', 'ja', 'zh']

async function getCachedReport(sql, cacheKey) {
  const rows = await sql`
    SELECT report
    FROM channel_analyses
    WHERE channel_id = ${cacheKey} AND expires_at > NOW()
    LIMIT 1
  `
  return rows[0]?.report || null
}

async function saveReport(sql, cacheKey, lang, report, processingTimeMs) {
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  const f = report.filter || {}
  const s = report.synthesisReport || {}
  await sql`
    INSERT INTO channel_analyses (
      channel_id, language,
      filter_score, filter_trusted, filter_flags, filter_reason,
      gpt_summary, claude_analysis, gemini_classification,
      overall_score, recommendation, executive_summary, key_insights, recommendations,
      report, processing_time_ms, generated_at, expires_at
    ) VALUES (
      ${cacheKey}, ${lang},
      ${f.score ?? null}, ${f.trusted ?? null}, ${JSON.stringify(f.flags ?? [])}, ${f.reason ?? null},
      ${JSON.stringify(report.analysisGPT ?? null)},
      ${JSON.stringify(report.analysisClaude ?? null)},
      ${JSON.stringify(report.analysisGemini ?? null)},
      ${s.overallScore ?? null}, ${s.recommendation ?? null}, ${s.executiveSummary ?? null},
      ${JSON.stringify(s.keyInsights ?? [])}, ${JSON.stringify(s.recommendations ?? [])},
      ${JSON.stringify(report)}, ${processingTimeMs},
      NOW(), ${expiresAt}
    )
    ON CONFLICT (channel_id) DO UPDATE SET
      language = EXCLUDED.language,
      filter_score = EXCLUDED.filter_score,
      filter_trusted = EXCLUDED.filter_trusted,
      filter_flags = EXCLUDED.filter_flags,
      filter_reason = EXCLUDED.filter_reason,
      gpt_summary = EXCLUDED.gpt_summary,
      claude_analysis = EXCLUDED.claude_analysis,
      gemini_classification = EXCLUDED.gemini_classification,
      overall_score = EXCLUDED.overall_score,
      recommendation = EXCLUDED.recommendation,
      executive_summary = EXCLUDED.executive_summary,
      key_insights = EXCLUDED.key_insights,
      recommendations = EXCLUDED.recommendations,
      report = EXCLUDED.report,
      processing_time_ms = EXCLUDED.processing_time_ms,
      generated_at = NOW(),
      expires_at = EXCLUDED.expires_at
  `
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405)
  }

  try {
    const body = await req.json()
    const { channelId, channelData } = body
    const lang = SUPPORTED_LANGS.includes(body.lang) ? body.lang : 'en'

    if (!channelId || !channelData) {
      return errorResponse('channelId and channelData required', 400)
    }

    const cacheKey = `${channelId}:${lang}`
    const sql = getSql()

    const cached = await getCachedReport(sql, cacheKey)
    if (cached) {
      return new Response(JSON.stringify({ success: true, report: cached, cached: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'X-Cache': 'HIT' },
      })
    }

    const startTime = Date.now()
    const graph = createChannelAnalysisGraph()
    const finalState = await graph.invoke({ channelId, channelData, lang })
    const processingTimeMs = Date.now() - startTime

    const { report } = finalState
    if (!report) {
      return errorResponse('Analysis produced no report', 500)
    }

    try {
      await saveReport(sql, cacheKey, lang, report, processingTimeMs)
    } catch (dbErr) {
      console.warn('Analysis cache write failed:', dbErr)
    }

    return new Response(
      JSON.stringify({ success: true, report, processingTime: processingTimeMs / 1000 }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'X-Cache': 'MISS' },
      },
    )
  } catch (err) {
    console.error('Analyze-channel error:', err)
    return errorResponse(err instanceof Error ? err.message : 'Internal server error')
  }
}
