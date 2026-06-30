// LangGraph state graph for multi-LLM channel analysis.
//
//   START → validateChannel → (shouldProceed)
//             ├─ score < 0.4 → buildRejectReport → END
//             └─ else → [quickSummaryGPT, deepAnalysisClaude, categorizeGemini] (parallel)
//                          → synthesizeReport → END

import { StateGraph, START, END, Annotation } from '@langchain/langgraph'
import {
  validateChannel,
  quickSummaryGPT,
  deepAnalysisClaude,
  categorizeGemini,
  synthesizeReport,
  buildRejectReport,
  shouldProceed,
} from './nodes.js'

const ChannelAnalysisState = Annotation.Root({
  channelId: Annotation(),
  channelData: Annotation(),
  lang: Annotation(),
  filters: Annotation(),
  analysisGPT: Annotation(),
  analysisClaude: Annotation(),
  analysisGemini: Annotation(),
  report: Annotation(),
})

let compiled = null

export function createChannelAnalysisGraph() {
  if (compiled) return compiled

  const graph = new StateGraph(ChannelAnalysisState)
    .addNode('validateChannel', validateChannel)
    .addNode('quickSummaryGPT', quickSummaryGPT)
    .addNode('deepAnalysisClaude', deepAnalysisClaude)
    .addNode('categorizeGemini', categorizeGemini)
    .addNode('synthesizeReport', synthesizeReport)
    .addNode('buildRejectReport', buildRejectReport)
    .addEdge(START, 'validateChannel')
    .addConditionalEdges('validateChannel', shouldProceed, {
      reject: 'buildRejectReport',
      quickSummaryGPT: 'quickSummaryGPT',
      deepAnalysisClaude: 'deepAnalysisClaude',
      categorizeGemini: 'categorizeGemini',
    })
    .addEdge('buildRejectReport', END)
    .addEdge('quickSummaryGPT', 'synthesizeReport')
    .addEdge('deepAnalysisClaude', 'synthesizeReport')
    .addEdge('categorizeGemini', 'synthesizeReport')
    .addEdge('synthesizeReport', END)

  compiled = graph.compile()
  return compiled
}
