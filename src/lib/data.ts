export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  joinDate: string;
};

export type Transaction = {
  id: string;
  customerName: string;
  type: "Deposit" | "Loan" | "Interest" | "Loan Repayment";
  amount: number;
  date: string; // ISO 8601 format yyyy-MM-dd
  cashAmount?: number;
  bankAmount?: number;
  status?: 'draft' | 'finalized';
  termId?: string; // Link to the financial term
};


export type MonthlyOverview = {
  month: string;
  deposits: number;
  loans: number;
}

export const customers: Customer[] = [
  { id: "1", name: "Alice Johnson", email: "alice@example.com", phone: "111-222-3333", joinDate: "2023-01-15" },
  { id: "2", name: "Bob Williams", email: "bob@example.com", phone: "222-333-4444", joinDate: "2023-02-20" },
  { id: "3", name: "Charlie Brown", email: "charlie@example.com", phone: "333-444-5555", joinDate: "2023-03-10" },
  { id: "4", name: "Diana Miller", email: "diana@example.com", phone: "444-555-6666", joinDate: "2023-04-05" },
];

// Let's make the initial transaction data empty so the session system is clean.
export const transactions: Transaction[] = [];

export const monthlyOverview: MonthlyOverview[] = [
    { month: "Jan", deposits: 18000, loans: 12000 },
    { month: "Feb", deposits: 22000, loans: 15000 },
    { month: "Mar", deposits: 25000, loans: 18000 },
    { month: "Apr", deposits: 28000, loans: 20000 },
    { month: "May", deposits: 32000, loans: 22000 },
    { month: "Jun", deposits: 35000, loans: 25000 },
];

    