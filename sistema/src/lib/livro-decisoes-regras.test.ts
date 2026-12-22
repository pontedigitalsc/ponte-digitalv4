import { test } from 'node:test'
import assert from 'node:assert/strict'
import { etapaNoLivro, podeDecidir, podeMudarExecucao } from './livro-decisoes-regras.ts'

test('etapas do Livro não se confundem', () => {
  assert.equal(etapaNoLivro({ decisao: null, status: 'PENDENTE' }), 'RECOMENDADA')
  assert.equal(etapaNoLivro({ decisao: 'ACEITA', status: 'PENDENTE' }), 'DECIDIDA')
  assert.equal(etapaNoLivro({ decisao: 'ADAPTADA', status: 'EM_ANDAMENTO' }), 'EM_EXECUCAO')
  assert.equal(etapaNoLivro({ decisao: 'ACEITA', status: 'CONCLUIDA' }), 'EXECUTADA')
  assert.equal(etapaNoLivro({ decisao: 'RECUSADA', status: 'PENDENTE' }), 'RECUSADA')
})

test('decide uma vez e antes de executar', () => {
  assert.equal(podeDecidir({ decisao: null, status: 'PENDENTE' }).ok, true)
  assert.equal(podeDecidir({ decisao: 'ACEITA', status: 'PENDENTE' }).ok, false)
  assert.equal(podeDecidir({ decisao: null, status: 'EM_ANDAMENTO' }).ok, false)
})

test('recusada não executa; executar sem decidir registra aceite implícito', () => {
  assert.equal(podeMudarExecucao({ decisao: 'RECUSADA', status: 'PENDENTE' }, 'CONCLUIDA').ok, false)
  assert.deepEqual(podeMudarExecucao({ decisao: null, status: 'PENDENTE' }, 'EM_ANDAMENTO'), { ok: true, decisaoImplicita: 'ACEITA' })
  assert.deepEqual(podeMudarExecucao({ decisao: 'ADAPTADA', status: 'EM_ANDAMENTO' }, 'CONCLUIDA'), { ok: true })
  assert.equal(podeMudarExecucao({ decisao: 'RECUSADA', status: 'PENDENTE' }, 'ABANDONADA').ok, true)
})
