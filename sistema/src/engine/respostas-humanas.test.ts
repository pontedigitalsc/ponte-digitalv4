import { test } from 'node:test'
import assert from 'node:assert/strict'
import { respostasHumanas, falaHumana } from './respostas-humanas.ts'

test('P110: código gravado vira a frase da opção para os motores de texto', () => {
  const h = respostasHumanas({ 'empresa.momento': 'depende_de_mim', 'empresa.clientes': 'confianca' })
  assert.equal(h['empresa.momento'], 'Depende muito de mim para funcionar')
  assert.notEqual(h['empresa.clientes'], 'confianca')
})

test('P110: detalhe e texto livre preservados; aplicar duas vezes não muda nada', () => {
  assert.equal(falaHumana('empresa.momento', 'outro — Abrindo uma filial'), 'Abrindo uma filial')
  const uma = respostasHumanas({ 'empresa.momento': 'crescendo_rapido — prazo de entrega' })
  assert.deepEqual(respostasHumanas(uma), uma)
  assert.equal(falaHumana('pergunta.desconhecida', 'qualquer coisa'), 'qualquer coisa')
  assert.equal(falaHumana('empresa.momento', null), null)
})
