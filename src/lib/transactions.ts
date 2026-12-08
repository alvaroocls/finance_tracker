import type { TransactionWithRelations } from './types'

export interface TransactionDateGroup {
  date: string
  net: number
  items: TransactionWithRelations[]
}

export function groupTransactionsByDate(
  transactions: TransactionWithRelations[],
): TransactionDateGroup[] {
  const map = new Map<string, TransactionDateGroup>()
  for (const tx of transactions) {
    let group = map.get(tx.date)
    if (!group) {
      group = { date: tx.date, net: 0, items: [] }
      map.set(tx.date, group)
    }
    group.items.push(tx)
    if (tx.type === 'income') group.net += Number(tx.amount)
    else if (tx.type === 'expense') group.net -= Number(tx.amount)
  }
  return [...map.values()]
}
