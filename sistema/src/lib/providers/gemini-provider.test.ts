import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GeminiStream } from './gemini-provider.ts'

// Regressão P105 / C3: o SDK entrega chunks INCREMENTAIS. A versão antiga
// tratava como acumulados e cortava o começo de cada chunk.

function streamFalso(partes: Array<string | Error | null>) {
  return (async function* () {
    for (const p of partes) {
      yield {
        text: () => {
          if (p instanceof Error) throw p
          return p ?? ''
        },
      }
    }
  })()
}

async function juntar(partes: Array<string | Error | null>): Promise<string> {
  let saida = ''
  for await (const c of new GeminiStream(streamFalso(partes))) saida += c.text ?? ''
  return saida
}

test('C3: texto montado é idêntico ao produzido pelo provedor', async () => {
  const partes = ['Olá! Analisei sua ', 'empresa e percebi ', 'que o caixa é o ponto ', 'mais urgente.']
  assert.equal(await juntar(partes), partes.join(''))
})

test('C3: palavras fragmentadas entre chunks e chunks de 1 caractere', async () => {
  const partes = ['Prec', 'ific', 'a', 'ção', ' ', 'c', 'e', 'r', 't', 'a']
  assert.equal(await juntar(partes), 'Precificação certa')
})

test('C3: chunks vazios e chunk bloqueado não derrubam o stream', async () => {
  const partes = ['Início ', '', null, new Error('Candidate was blocked due to SAFETY'), 'fim.']
  assert.equal(await juntar(partes), 'Início fim.')
})

test('C3: chunk grande passa inteiro', async () => {
  const grande = 'x'.repeat(50_000)
  assert.equal(await juntar(['a', grande, 'b']), 'a' + grande + 'b')
})
