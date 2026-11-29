import { GoogleGenerativeAI } from '@google/generative-ai'
import type { AIProvider, AIStream, ChatMessage, StreamChunk } from '@/lib/ai-provider'

/**
 * P105 / C3 — no SDK @google/generative-ai, cada chunk de `generateContentStream`
 * traz SOMENTE o texto novo (o SDK não acumula; ver `processStream`). A versão
 * anterior tratava cada chunk como texto acumulado e fazia
 * `chunk.slice(textoAnterior.length)`, descartando o começo de cada pedaço:
 * "Olá! Analisei sua empresa e percebi..." chegava como "Olá! Analisei sua nto".
 *
 * Agora: cada chunk é repassado inteiro, na ordem. Um chunk sem texto
 * (ex.: bloqueado por segurança — `text()` lança) não derruba o stream.
 */
/** Formato mínimo do chunk do SDK que usamos: `text()` pode lançar (chunk bloqueado). */
interface ChunkGemini {
  text?: () => string
}

export class GeminiStream implements AIStream {
  private stream: AsyncIterable<ChunkGemini>

  constructor(stream: AsyncIterable<ChunkGemini>) {
    this.stream = stream
  }

  async *[Symbol.asyncIterator](): AsyncIterator<StreamChunk> {
    for await (const chunk of this.stream) {
      let texto = ''
      try {
        texto = chunk?.text?.() ?? ''
      } catch {
        texto = '' // chunk sem candidato/texto — segue para o próximo
      }
      if (texto) yield { type: 'text', text: texto }
    }
  }
}

export class GeminiProvider implements AIProvider {
  readonly identificacao = { provedor: 'google', modelo: process.env.AI_MODEL ?? 'gemini-2.5-flash' }
  private client: GoogleGenerativeAI

  constructor(apiKey: string) {
    this.client = new GoogleGenerativeAI(apiKey)
  }

  async streamChat(messages: ChatMessage[], opts?: { system?: string; maxTokens?: number }) {
    const model = this.client.getGenerativeModel({
      model: process.env.AI_MODEL ?? 'gemini-2.5-flash',
      systemInstruction: opts?.system,
      generationConfig: {
        maxOutputTokens: opts?.maxTokens ?? 1024,
      },
    }, process.env.GEMINI_BASE_URL ? { baseUrl: process.env.GEMINI_BASE_URL } : undefined) // P107-C: só testes/proxy

    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }))

    const result = await model.generateContentStream({ contents })
    return new GeminiStream(result.stream)
  }
}
