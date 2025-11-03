
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

type SettingsState = {
  interestRate: number;
  setInterestRate: (rate: number) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      interestRate: 2, // Default interest rate
      setInterestRate: (rate) => set({ interestRate: rate }),
    }),
    {
      name: 'settings-storage', // unique name
      storage: createJSONStorage(() => localStorage),
    }
  )
);
