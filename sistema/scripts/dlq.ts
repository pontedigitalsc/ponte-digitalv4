// P107-B — inspeção e reprocessamento de dead letters (operador).
// Uso: npm run dlq -- listar [tenantId] | reprocessar <id> [--forcar] | descartar <id> <motivo>
// Imprime só IDs, tipos, classe e estado (sem payload nem stack).
import '@/engine/index' // registra os handlers, como em produção
import { listarDeadLetters, reprocessarDeadLetter, descartarDeadLetter } from '@/engine/dead-letter-reprocessamento'
import { prisma } from '@/lib/prisma'

const [cmd, arg, ...resto] = process.argv.slice(2)
try {
  if (cmd === 'listar') console.table(await listarDeadLetters({ tenantId: arg }))
  else if (cmd === 'reprocessar' && arg) console.log(await reprocessarDeadLetter(arg, { forcar: resto.includes('--forcar') }))
  else if (cmd === 'descartar' && arg) console.log({ descartado: await descartarDeadLetter(arg, resto.join(' ') || 'sem motivo') })
  else console.log('Uso: npm run dlq -- listar [tenantId] | reprocessar <id> [--forcar] | descartar <id> <motivo>')
} finally {
  await prisma.$disconnect()
}
