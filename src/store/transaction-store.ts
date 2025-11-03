
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { transactions as initialTransactions, type Transaction } from '@/lib/data';
import { format, parseISO, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';

type TransactionState = {
  transactions: Transaction[];
  addTransactions: (newTransactions: (Omit<Transaction, 'id'> & { termId?: string })[]) => void;
  removeTransactionsByMonth: (monthDate: Date, types: Transaction['type'] | Transaction['type'][]) => void;
  removeTransactionsByTermId: (termId: string) => void;
  resetAllTransactions: () => void;
};

export const useTransactionStore = create<TransactionState>()(
  persist(
    (set, get) => ({
      transactions: initialTransactions,
      addTransactions: (newTransactions) => {
        const transactionsWithIds = newTransactions.map(t => ({
          ...t,
          id: Math.random().toString(36).substr(2, 9),
        }));
        set((state) => ({
          transactions: [...state.transactions, ...transactionsWithIds],
        }));
      },
      removeTransactionsByMonth: (monthDate, types) => {
        const monthStart = startOfMonth(monthDate);
        const monthEnd = endOfMonth(monthDate);
        const typesToRemove = Array.isArray(types) ? types : [types];

        set((state) => ({
          transactions: state.transactions.filter(t => {
            const txDate = parseISO(t.date);
            const isEntryForMonth = isWithinInterval(txDate, { start: monthStart, end: monthEnd });
            const isTypeToRemove = typesToRemove.includes(t.type);
            return !(isEntryForMonth && isTypeToRemove);
          }),
        }));
      },
      removeTransactionsByTermId: (termId) => {
        set((state) => ({
          transactions: state.transactions.filter(t => t.termId !== termId),
        }));
      },
      resetAllTransactions: () => {
        set({ transactions: [] });
      },
    }),
    {
      name: 'transaction-storage', // unique name
      storage: createJSONStorage(() => localStorage), // (optional) by default, 'localStorage' is used
    }
  )
);

    
