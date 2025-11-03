
"use client";

import React, { createContext, useContext, ReactNode } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { produce } from 'immer';

export type FinancialTerm = {
  id: string;
  startDate: string; // ISO String
  endDate: string | null; // ISO String or null
  isFinalized: boolean;
};

type TermState = {
  terms: FinancialTerm[];
  activeTermId: string | null;
  startNewTerm: (startDate: Date) => void;
  endCurrentTerm: () => void;
  setActiveTerm: (termId: string | null) => void;
  deleteTerm: (termId: string) => void;
  revertLastFinalizedTerm: () => void;
  deleteAllTerms: () => void;
};

const useTermStore = create<TermState>()(
  persist(
    (set, get) => ({
      terms: [],
      activeTermId: null,
      startNewTerm: (startDate) => {
        const newTerm: FinancialTerm = {
          id: `term-${Date.now()}`,
          startDate: startDate.toISOString(),
          endDate: null,
          isFinalized: false,
        };
        set(produce((draft: TermState) => {
          draft.terms.push(newTerm);
          draft.activeTermId = newTerm.id;
        }));
      },
      endCurrentTerm: () => {
         set(produce((draft: TermState) => {
           const activeTerm = draft.terms.find(t => t.id === draft.activeTermId);
           if (activeTerm && !activeTerm.isFinalized) {
             activeTerm.endDate = new Date().toISOString();
             activeTerm.isFinalized = true;
             draft.activeTermId = null; 
           }
         }));
      },
      setActiveTerm: (termId) => {
        set({ activeTermId: termId });
      },
      deleteTerm: (termId) => {
        set(produce((draft: TermState) => {
          draft.terms = draft.terms.filter(t => t.id !== termId);
          if (draft.activeTermId === termId) {
            draft.activeTermId = null;
          }
        }));
      },
      revertLastFinalizedTerm: () => {
        set(produce((draft: TermState) => {
          const lastFinalized = draft.terms
            .filter(t => t.isFinalized)
            .sort((a, b) => new Date(b.endDate!).getTime() - new Date(a.endDate!).getTime())[0];
          
          if (lastFinalized) {
            const termToRevert = draft.terms.find(t => t.id === lastFinalized.id);
            if (termToRevert) {
              termToRevert.isFinalized = false;
              termToRevert.endDate = null;
              draft.activeTermId = termToRevert.id;
            }
          }
        }));
      },
      deleteAllTerms: () => {
        set({ terms: [], activeTermId: null });
      }
    }),
    {
      name: 'financial-term-storage',
      storage: createJSONStorage(() => localStorage),
    }
  )
);

// Custom hook that derives activeTerm from activeTermId
export const useTerm = () => {
    const store = useTermStore();
    const activeTerm = store.terms.find(term => term.id === store.activeTermId) ?? null;

    return { ...store, activeTerm };
};


// Provider component to wrap the app
const TermContext = createContext<ReturnType<typeof useTerm> | undefined>(undefined);

export const TermProvider = ({ children }: { children: ReactNode }) => {
  const store = useTerm();
  return <TermContext.Provider value={store}>{children}</TermContext.Provider>;
};

export const useTermStoreContext = () => {
  const context = useContext(TermContext);
  if (context === undefined) {
    throw new Error('useTermStoreContext must be used within a TermProvider');
  }
  return context;
};

    