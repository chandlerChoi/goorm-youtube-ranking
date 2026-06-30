import { errorResponse, jsonResponse } from '../lib/api-utils.js'
import { validateChannel } from '../lib/graph/nodes.js'

// Node serverless runtime (NOT edge): reuses the Claude/OpenAI trust validator.

const SUPPORTED_LANGS = ['en', 'ko', 'ja', 'zh']
const MAX_CHANNELS = 20

// Evaluate one channel's trust, never throwing — a single bad channel must not
// fail the whole batch.
async function evaluate(channel, lang) {
  const channelId = channel.channelId || channel.id
  try {
    const { filters } = await validateChannel({ channelData: { ...channel, channelId }, lang })
    return {
      channelId,
      score: filters.score,
      trusted: filters.trusted,
      flags: filters.flags || [],
      reason: filters.reason || '',
    }
  } catch (err) {
    return {
      channelId,
      score: 0,
      trusted: false,
      flags: ['error'],
      reason: err instanceof Error ? err.message : 'Validation failed',
      error: true,
    }
  }
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405)
  }

  try {
    const body = await req.json()
    const { channels } = body
    const threshold = typeof body.threshold === 'number' ? body.threshold : 0.6
    const lang = SUPPORTED_LANGS.includes(body.lang) ? body.lang : 'en'

    if (!Array.isArray(channels) || channels.length === 0) {
      return errorResponse('channels array required', 400)
    }
    if (channels.length > MAX_CHANNELS) {
      return errorResponse(`Too many channels (max ${MAX_CHANNELS})`, 400)
    }

    const results = await Promise.all(channels.map((c) => evaluate(c, lang)))
    const filtered = results.filter((r) => !r.error && r.score >= threshold)

    return jsonResponse({
      success: true,
      threshold,
      filtered,
      filtered_count: filtered.length,
      total_count: channels.length,
    })
  } catch (err) {
    console.error('Filter-channels error:', err)
    return errorResponse(err instanceof Error ? err.message : 'Internal server error')
  }
}
