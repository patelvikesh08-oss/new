import { z } from "zod";

export const customerSchema = z.object({
  name: z.string().min(2, { message: "Name must be at least 2 characters." }),
  email: z.string().email({ message: "Invalid email address." }).optional().or(z.literal('')),
  phone: z.string().min(10, { message: "Phone number must be at least 10 digits." }).optional().or(z.literal('')),
});

export type CustomerSchema = z.infer<typeof customerSchema>;

export const depositSchema = z.object({
  customerId: z.string().min(1, { message: "Please select a customer." }),
  cashAmount: z.number().optional(),
  bankAmount: z.number().optional(),
  date: z.date({ required_error: "A date is required." }),
});

export type DepositSchema = z.infer<typeof depositSchema>;

const paymentAmountSchema = z.object({
  cash: z.number().optional(),
  bank: z.number().optional(),
});

export const loanSchema = z.object({
    customerId: z.string().min(1, { message: "Please select a customer." }),
    newLoan: paymentAmountSchema.optional(),
    loanIncrease: paymentAmountSchema.optional(),
    loanDecrease: paymentAmountSchema.optional(),
    carryForwardLoan: z.number().optional(),
    interestRate: z.number().min(0, { message: "Interest rate cannot be negative." }).optional(),
    date: z.date({ required_error: "A date is required."}),
});

export type LoanSchema = z.infer<typeof loanSchema>;
