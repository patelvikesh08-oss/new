
"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/components/ui/form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import { useForm, useFieldArray, useWatch, Control, FormProvider } from "react-hook-form";
import { loanSchema } from "@/lib/schemas";
import { type Customer, type Transaction } from "@/lib/data";
import { format, parseISO, isBefore, startOfMonth, endOfMonth, isWithinInterval, isSameMonth } from "date-fns";
import { PlusCircle, CalendarIcon, Lock, Printer, RefreshCw, Edit, AlertCircle, Trash2, Save, FileDown } from "lucide-react";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { z } from "zod";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useTransactionStore } from "@/store/transaction-store";
import { useSettingsStore } from "@/store/settings-store";
import { useTermStoreContext } from "@/store/term-store";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection } from "firebase/firestore";
import Papa from "papaparse";


type PaymentAmount = {
  cash?: number;
  bank?: number;
};

type FormValues = {
  loans: (Partial<z.infer<typeof loanSchema>> & {
    customerId: string;
    customerName: string;
    carryForwardLoan?: number;
    newLoan?: PaymentAmount;
    loanIncrease?: PaymentAmount;
    loanDecrease?: PaymentAmount;
    calculatedInterest?: PaymentAmount;
    autoCalculatedInterestAmount?: number;
  })[];
};

function PaymentInput({
  control,
  name,
  placeholder,
  disabled,
  autoCalculatedAmount,
}: {
  control: Control<FormValues>;
  name: `loans.${number}.${
    | "newLoan"
    | "loanIncrease"
    | "loanDecrease"
    | "calculatedInterest"}`;
  placeholder: string;
  disabled?: boolean;
  autoCalculatedAmount?: number;
}) {
  const { setValue, getValues } = useForm({
    defaultValues: useWatch({ control }),
  });
  const paymentAmount = useWatch({ control, name });

  const determineMethod = useCallback(() => {
    const values = getValues(name);
    const cash = values?.cash || 0;
    const bank = values?.bank || 0;

    if (cash > 0 && bank > 0) return "split";
    if (bank > 0) return "bank";
    return "cash";
  }, [getValues, name]);

  const [currentMethod, setCurrentMethod] = useState<'cash' | 'bank' | 'split'>(determineMethod());
  
  useEffect(() => {
    setCurrentMethod(determineMethod());
  }, [paymentAmount, determineMethod]);

  const total = (paymentAmount?.cash || 0) + (paymentAmount?.bank || 0);

  const isInterestField = name.endsWith("calculatedInterest");
  
  const [splitCash, setSplitCash] = useState(paymentAmount?.cash ?? undefined);
  const [splitBank, setSplitBank] = useState(paymentAmount?.bank ?? undefined);
  
  const isSplitTotalValid = useMemo(() => {
    if (isInterestField && currentMethod === 'split') {
      return (splitCash || 0) + (splitBank || 0) === autoCalculatedAmount;
    }
    return true;
  }, [isInterestField, currentMethod, splitCash, splitBank, autoCalculatedAmount]);

  useEffect(() => {
    if (isInterestField && autoCalculatedAmount !== undefined) {
      if (currentMethod === "cash") {
        setValue(name, { cash: autoCalculatedAmount, bank: undefined });
      } else if (currentMethod === "bank") {
        setValue(name, { cash: undefined, bank: autoCalculatedAmount });
      } else if (currentMethod === "split") {
        const currentCash = getValues(name)?.cash || 0;
        const currentBank = getValues(name)?.bank || 0;
        if (currentCash + currentBank !== autoCalculatedAmount) {
          setValue(name, { cash: autoCalculatedAmount, bank: 0 });
          setSplitCash(autoCalculatedAmount);
          setSplitBank(0);
        } else {
          setSplitCash(currentCash);
          setSplitBank(currentBank);
        }
      }
    }
  }, [currentMethod, autoCalculatedAmount, isInterestField, name, setValue, getValues]);
  
  const handleSplitChange = (type: 'cash' | 'bank', value: number | undefined) => {
    let newCash = type === 'cash' ? value : splitCash;
    let newBank = type === 'bank' ? value : splitBank;
    setSplitCash(newCash);
    setSplitBank(newBank);
    
    if ((newCash || 0) + (newBank || 0) === autoCalculatedAmount) {
        setValue(name, { cash: newCash || 0, bank: newBank || 0 });
    }
  };

  const buttonDisplay = useMemo(() => {
    if (total <= 0) return placeholder;

    const cash = paymentAmount?.cash || 0;
    const bank = paymentAmount?.bank || 0;

    if (cash > 0 && bank > 0) {
      return (
        <span className="flex items-center gap-1 text-xs">
          <span>Cash: {cash.toLocaleString()}</span>
          <span>+</span>
          <span>Bank: {bank.toLocaleString()}</span>
          <span>=</span>
          <span className="font-bold">₹{total.toLocaleString()}</span>
        </span>
      );
    }
    
    let prefix = "";
    if (cash > 0) {
      prefix = "Cash: ";
    } else if (bank > 0) {
      prefix = "Bank: ";
    }

    return (
      <span className="flex items-center gap-1">
        <span className="text-muted-foreground">{prefix}</span>
        <span>₹{total.toLocaleString()}</span>
      </span>
    );
  }, [total, paymentAmount, placeholder]);

  return (
    <div className="relative h-full">
      <Popover onOpenChange={(open) => {
          if (open) {
              setCurrentMethod(determineMethod());
              const currentVals = getValues(name);
              if(isInterestField){
                setSplitCash(currentVals?.cash ?? undefined);
                setSplitBank(currentVals?.bank ?? undefined);
              }
          }
      }}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn("w-full justify-start font-normal no-print", total > 0 ? 'text-foreground' : 'text-muted-foreground', !isSplitTotalValid && "border-red-500 text-red-500")}
            disabled={disabled}
          >
            {buttonDisplay}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-60">
          <div className="space-y-4">
            <Select
              value={currentMethod}
              onValueChange={(value: "cash" | "bank" | "split") =>
                setCurrentMethod(value)
              }
              disabled={isInterestField}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select method" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="bank">Bank</SelectItem>
                <SelectItem value="split">Split</SelectItem>
              </SelectContent>
            </Select>

            {isInterestField ? (
              <>
                 {(currentMethod === "cash" || currentMethod === "split") && (
                  <FormItem>
                    <Label>Cash</Label>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="Cash amount"
                        readOnly={currentMethod !== 'split'}
                        value={currentMethod === 'split' ? splitCash ?? '' : total || ''}
                        onChange={(e) => currentMethod === 'split' && handleSplitChange('cash', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                        className={cn(currentMethod !== 'split' && "bg-muted")}
                      />
                    </FormControl>
                  </FormItem>
                )}
                {(currentMethod === "bank" || currentMethod === "split") && (
                  <FormItem>
                    <Label>Bank</Label>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="Bank amount"
                        readOnly={currentMethod !== 'split'}
                        value={currentMethod === 'split' ? splitBank ?? '' : total || ''}
                        onChange={(e) => currentMethod === 'split' && handleSplitChange('bank', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                         className={cn(currentMethod !== 'split' && "bg-muted")}
                      />
                    </FormControl>
                  </FormItem>
                )}
              </>
            ) : (
              <>
                {(currentMethod === "cash" || currentMethod === "split") && (
                  <FormField
                    control={control}
                    name={`${name}.cash`}
                    render={({ field }) => (
                      <FormItem>
                        <Label>Cash</Label>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="Cash amount"
                            {...field}
                            value={field.value ?? ""}
                            disabled={currentMethod === 'bank'}
                            onChange={(e) => {
                              const value = e.target.value;
                              field.onChange(value === "" ? undefined : parseFloat(value));
                              if (currentMethod === 'cash') setValue(`${name}.bank`, undefined);
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                )}
                {(currentMethod === "bank" || currentMethod === "split") && (
                  <FormField
                    control={control}
                    name={`${name}.bank`}
                    render={({ field }) => (
                      <FormItem>
                        <Label>Bank</Label>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="Bank amount"
                            {...field}
                            value={field.value ?? ""}
                            disabled={currentMethod === 'cash'}
                            onChange={(e) => {
                              const value = e.target.value;
                              field.onChange(value === "" ? undefined : parseFloat(value));
                              if (currentMethod === 'bank') setValue(`${name}.cash`, undefined);
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                )}
              </>
            )}
            
            {isInterestField && currentMethod === 'split' && !isSplitTotalValid && (
                <p className="text-xs text-red-600">Incorrect value. Total must be ₹{autoCalculatedAmount?.toLocaleString()}.</p>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <div className="print-only absolute inset-0 flex items-end justify-center p-2 pb-1 text-center print-amount">
        {total > 0 ? `₹${total.toLocaleString()}` : "-"}
      </div>
    </div>
  );
}


function LoanRow({
  control,
  index,
  disabled,
}: {
  control: Control<FormValues>;
  index: number;
  disabled: boolean;
}) {
  const carryForwardLoan = useWatch({ control, name: `loans.${index}.carryForwardLoan` }) || 0;
  const newLoan = useWatch({ control, name: `loans.${index}.newLoan` });
  const loanIncrease = useWatch({ control, name: `loans.${index}.loanIncrease` });
  const loanDecrease = useWatch({ control, name: `loans.${index}.loanDecrease` });
  const autoCalculatedInterestAmount = useWatch({ control, name: `loans.${index}.autoCalculatedInterestAmount` });
  const calculatedInterest = useWatch({ control, name: `loans.${index}.calculatedInterest` });


  const newLoanTotal = (newLoan?.cash || 0) + (newLoan?.bank || 0);
  const increaseTotal = (loanIncrease?.cash || 0) + (loanIncrease?.bank || 0);
  const decreaseTotal = (loanDecrease?.cash || 0) + (loanDecrease?.bank || 0);
  
  const hasCarryForward = carryForwardLoan > 0;
  const totalLoan = hasCarryForward ? carryForwardLoan + increaseTotal - decreaseTotal : newLoanTotal;
  
  const adjustmentIncreaseTotal = newLoanTotal + increaseTotal;
  const netAdjustment = adjustmentIncreaseTotal - decreaseTotal;

  const shouldHideRow = totalLoan === 0 && (calculatedInterest?.cash || 0) + (calculatedInterest?.bank || 0) === 0 && netAdjustment === 0 && carryForwardLoan === 0;

  return (
    <TableRow className={cn(shouldHideRow && "print-hide")}>
      <TableCell className="p-2 font-medium text-center w-[50px]">{index + 1}</TableCell>
      <TableCell className="p-2">
        <FormField
          control={control}
          name={`loans.${index}.customerName`}
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input {...field} readOnly className="border-none bg-transparent" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name={`loans.${index}.customerId`}
          render={({ field }) => <Input type="hidden" {...field} />}
        />
      </TableCell>
      <TableCell className="p-2 print-amount">
        <div className="relative h-full flex items-end justify-center pb-1">
            <div className="print-only absolute inset-0 flex items-end justify-center pb-1 print-amount">{carryForwardLoan > 0 ? `₹${carryForwardLoan.toLocaleString()}` : '-'}</div>
            <Input
              type="number"
              placeholder="Carry Forward"
              readOnly
              disabled={!hasCarryForward}
              className={cn("border-none bg-transparent no-print text-right", !hasCarryForward && "text-muted-foreground")}
              value={carryForwardLoan || ""}
            />
        </div>
      </TableCell>
      <TableCell
        className="p-0 text-center print-amount"
      >
        <PaymentInput
          control={control}
          name={`loans.${index}.newLoan`}
          placeholder="New Loan"
          disabled={disabled || hasCarryForward}
        />
      </TableCell>
       <TableCell className="p-2 print-only print-amount adjustment-cell text-center">
          {netAdjustment !== 0 ? `${netAdjustment > 0 ? '+' : ''}₹${netAdjustment.toLocaleString()}` : '-'}
      </TableCell>
      <TableCell
        className="p-0 text-center print-amount"
      >
        <PaymentInput
          control={control}
          name={`loans.${index}.loanIncrease`}
          placeholder="Increase"
          disabled={disabled || !hasCarryForward}
        />
      </TableCell>
      <TableCell
        className="p-0 text-center print-amount"
      >
        <PaymentInput
          control={control}
          name={`loans.${index}.loanDecrease`}
          placeholder="Decrease"
          disabled={disabled || (!hasCarryForward && newLoanTotal === 0)}
        />
      </TableCell>
       <TableCell className="p-2 print-amount">
          <div className="relative h-full flex items-end justify-center pb-1">
            <div className="print-only absolute inset-0 flex items-end justify-center pb-1 print-amount">{totalLoan > 0 ? `₹${totalLoan.toLocaleString()}` : '-'}</div>
            <Input 
              readOnly 
              value={totalLoan > 0 ? `₹${totalLoan.toLocaleString()}` : ""} 
              className="border-none bg-transparent no-print text-right"
            />
          </div>
      </TableCell>
      <TableCell className="p-2 print-amount">
          <PaymentInput
            control={control}
            name={`loans.${index}.calculatedInterest`}
            placeholder="Interest"
            disabled={!hasCarryForward || disabled}
            autoCalculatedAmount={autoCalculatedInterestAmount}
          />
          <FormField
            control={control}
            name={`loans.${index}.autoCalculatedInterestAmount`}
            render={({ field }) => <Input type="hidden" {...field} />}
        />
      </TableCell>
    </TableRow>
  );
}

export default function LoanPage() {
  const {
    transactions,
    addTransactions,
    removeTransactionsByMonth,
  } = useTransactionStore();
  const { interestRate } = useSettingsStore();
  const { activeTerm } = useTermStoreContext();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [isFormLocked, setIsFormLocked] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  
  const { toast } = useToast();
  
  const firestore = useFirestore();
  const customersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, "customers");
  }, [firestore]);
  const { data: customers, isLoading: customersLoading } = useCollection<Customer>(customersQuery);

  const defaultFormValues: FormValues = useMemo(() => {
    if (!customers) return { loans: [] };
    return {
      loans: customers.map((c) => ({
        customerId: c.id,
        customerName: c.name,
        carryForwardLoan: undefined,
        newLoan: { cash: undefined, bank: undefined },
        loanIncrease: { cash: undefined, bank: undefined },
        loanDecrease: { cash: undefined, bank: undefined },
        calculatedInterest: { cash: undefined, bank: undefined },
        autoCalculatedInterestAmount: undefined,
      })),
    }
  }, [customers]);

  const form = useForm<FormValues>({
    defaultValues: defaultFormValues,
  });
  const { control, reset, watch, handleSubmit, formState: { isSubmitting } } = form;

  const fields = useFieldArray({
    control: control,
    name: "loans",
  }).fields;

  const watchedLoans = watch("loans");
  
  const submittedMonths = useMemo(() => {
    const months = new Map<string, 'draft' | 'finalized'>();
    transactions.forEach(t => {
      if (t.type === "Loan" || t.type === "Interest" || t.type === "Loan Repayment") {
        const monthStr = format(parseISO(t.date), 'yyyy-MM');
         if (t.status === 'finalized') {
          months.set(monthStr, 'finalized');
        } else if (!months.has(monthStr)) {
          months.set(monthStr, 'draft');
        }
      }
    });
    return months;
  }, [transactions]);
  
   const isFinalizedForMonth = useMemo(() => {
    if (!selectedDate) return false;
    return submittedMonths.get(format(selectedDate, 'yyyy-MM')) === 'finalized';
  }, [selectedDate, submittedMonths]);
  
  const canDelete = useMemo(() => {
    if (!selectedDate) return false;
    return isSameMonth(selectedDate, new Date());
  }, [selectedDate]);

  const getCarryForwardLoans = useCallback((entryDate: Date, allTransactions: Transaction[], customersList: Customer[]) => {
      const carryForwards: { [customerId: string]: number } = {};
      const previousMonthStart = startOfMonth(entryDate);

      customersList.forEach(customer => {
          let runningBalance = 0;
            
          const customerTransactions = allTransactions
            .filter(t => t.customerName === customer.name && (t.type === 'Loan' || t.type === 'Loan Repayment') && isBefore(parseISO(t.date), previousMonthStart))
            .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime());

          for (const t of customerTransactions) {
              if (t.type === 'Loan') {
                  runningBalance += t.amount;
              } else if (t.type === 'Loan Repayment') {
                  runningBalance -= t.amount;
              }
          }
          
          if(runningBalance > 0) {
             carryForwards[customer.id] = runningBalance;
          }
      });

      return carryForwards;

  }, []);
  
  
  useEffect(() => {
    setSelectedDate(new Date());
  }, []);

  const { fundsAtStartOfMonth, currentlyAllocated, liveAvailableForLoan } = useMemo(() => {
    if (!activeTerm) return { fundsAtStartOfMonth: 0, currentlyAllocated: 0, liveAvailableForLoan: 0 };
    
    const monthStart = selectedDate ? startOfMonth(selectedDate) : new Date();
    const termStart = new Date(activeTerm.startDate);
    
    let liveTotalInCash = 0;
    let liveTotalInBank = 0;
    
    transactions
      .filter(t => {
        const tDate = parseISO(t.date);
        return isWithinInterval(tDate, { start: termStart, end: monthStart }) && t.termId === activeTerm.id;
      })
      .forEach(t => {
        switch (t.type) {
            case 'Deposit':
            case 'Interest':
            case 'Loan Repayment':
                liveTotalInCash += t.cashAmount || 0;
                liveTotalInBank += t.bankAmount || 0;
                break;
            case 'Loan':
                liveTotalInCash -= t.cashAmount || 0;
                liveTotalInBank -= t.bankAmount || 0;
                break;
        }
    });

    const fundsStart = liveTotalInCash + liveTotalInBank;

    const allocated = watchedLoans.reduce((acc, loan) => {
      const newLoan = (loan.newLoan?.cash || 0) + (loan.newLoan?.bank || 0);
      const increase = (loan.loanIncrease?.cash || 0) + (loan.loanIncrease?.bank || 0);
      return acc + newLoan + increase;
    }, 0);

    const available = fundsStart - allocated;

    return { 
      fundsAtStartOfMonth: fundsStart,
      currentlyAllocated: allocated,
      liveAvailableForLoan: available,
    };
  }, [transactions, selectedDate, watchedLoans, activeTerm]);


  const insufficientFunds = liveAvailableForLoan < 0;

  const loadDataForDate = useCallback((date: Date) => {
    if (!customers) return;
    const monthStr = format(date, 'yyyy-MM');
    const monthStatus = submittedMonths.get(monthStr);

    setIsFormLocked(activeTerm?.isFinalized || monthStatus === 'finalized');

    const monthStart = startOfMonth(date);
    const monthEnd = endOfMonth(date);

    const transactionsForMonth = transactions.filter(t => {
      const txDate = parseISO(t.date);
      return isWithinInterval(txDate, { start: monthStart, end: monthEnd }) && (t.type === 'Loan' || t.type === 'Loan Repayment' || t.type === 'Interest');
    });

    const carryForwards = getCarryForwardLoans(date, transactions, customers);
    
    if (transactionsForMonth.length > 0) {
      const newFormValues = customers.map(c => {
          const carryForwardLoan = carryForwards[c.id] > 0 ? carryForwards[c.id] : undefined;
          
          const customerTx = transactionsForMonth.filter(tx => tx.customerName === c.name);
          
          const newLoanTx = customerTx.find(tx => tx.type === 'Loan' && !carryForwardLoan);
          const loanIncreaseTx = customerTx.find(tx => tx.type === 'Loan' && !!carryForwardLoan);
          const loanDecreaseTx = customerTx.find(tx => tx.type === 'Loan Repayment');
          const calculatedInterestTx = customerTx.find(tx => tx.type === 'Interest');
          const autoCalculatedInterestAmount = carryForwardLoan ? Math.round((carryForwardLoan * interestRate) / 100) : undefined;

          return {
              customerId: c.id,
              customerName: c.name,
              carryForwardLoan: carryForwardLoan,
              newLoan: { cash: newLoanTx?.cashAmount, bank: newLoanTx?.bankAmount },
              loanIncrease: { cash: loanIncreaseTx?.cashAmount, bank: loanIncreaseTx?.bankAmount },
              loanDecrease: { cash: loanDecreaseTx?.cashAmount, bank: loanDecreaseTx?.bankAmount },
              calculatedInterest: { cash: calculatedInterestTx?.cashAmount, bank: calculatedInterestTx?.bankAmount },
              autoCalculatedInterestAmount: autoCalculatedInterestAmount,
          };
      });
      reset({ loans: newFormValues });
    } else {
       const newFormValues = customers.map(c => {
        const carryForwardLoan = carryForwards[c.id] > 0 ? carryForwards[c.id] : undefined;
        const autoCalculatedInterestAmount = carryForwardLoan ? Math.round((carryForwardLoan * interestRate) / 100) : undefined;
        
        let calculatedInterest: PaymentAmount = { cash: undefined, bank: undefined };
        if (autoCalculatedInterestAmount) {
            calculatedInterest = { cash: autoCalculatedInterestAmount, bank: 0 };
        }

        return {
            ...defaultFormValues.loans[0],
            customerId: c.id,
            customerName: c.name,
            carryForwardLoan: carryForwardLoan,
            newLoan: { cash: undefined, bank: undefined },
            loanIncrease: { cash: undefined, bank: undefined },
            loanDecrease: { cash: undefined, bank: undefined },
            calculatedInterest: calculatedInterest,
            autoCalculatedInterestAmount: autoCalculatedInterestAmount,
        };
      });
      reset({ loans: newFormValues });
    }
    
  }, [transactions, getCarryForwardLoans, reset, defaultFormValues, submittedMonths, interestRate, activeTerm, customers]);
  
  const handleRefresh = useCallback(() => {
    if (selectedDate) {
      loadDataForDate(selectedDate);
    }
  }, [selectedDate, loadDataForDate]);

  const handleDateChange = (date: Date | undefined) => {
    if (date) {
      reset(defaultFormValues, { keepValues: false });
      setSelectedDate(date);
    }
  };


  useEffect(() => {
    if (selectedDate && customers) {
      loadDataForDate(selectedDate);
    }
  }, [selectedDate, loadDataForDate, customers]);


  function handleSave(data: FormValues, status: 'draft' | 'finalized') {
    if (!activeTerm || activeTerm.isFinalized) {
      toast({
        variant: "destructive",
        title: "Session Finalized",
        description: "The current financial session is locked. Start a new session in settings to continue.",
      });
      return;
    }
    if (status === 'finalized' && currentlyAllocated > fundsAtStartOfMonth) {
      toast({
        variant: "destructive",
        title: "Insufficient Funds",
        description: "Cannot save entry because available loan balance is negative.",
      });
      return;
    }
    if (!selectedDate) return;
    const entryDate = selectedDate;

    removeTransactionsByMonth(entryDate, ['Loan', 'Loan Repayment', 'Interest']);

    const allNewTransactions: Omit<Transaction, "id">[] = [];

    data.loans
      .forEach((loan) => {
        const carryForwardLoan = loan.carryForwardLoan || 0;
        const newLoanTotal = (loan.newLoan?.cash || 0) + (loan.newLoan?.bank || 0);
        const increaseTotal = (loan.loanIncrease?.cash || 0) + (loan.loanIncrease?.bank || 0);
        const decreaseTotal = (loan.loanDecrease?.cash || 0) + (loan.loanDecrease?.bank || 0);
        const interestTotal = (loan.calculatedInterest?.cash || 0) + (loan.calculatedInterest?.bank || 0);

        const hasCarryForward = carryForwardLoan > 0;
        
        if (newLoanTotal > 0 && !hasCarryForward) {
             allNewTransactions.push({
              customerName: loan.customerName!,
              type: "Loan" as const,
              amount: newLoanTotal,
              date: format(entryDate, "yyyy-MM-dd"),
              cashAmount: loan.newLoan?.cash,
              bankAmount: loan.newLoan?.bank,
              status: status,
              termId: activeTerm.id
           });
        }
        
        if (increaseTotal > 0 && hasCarryForward) {
             allNewTransactions.push({
              customerName: loan.customerName!,
              type: "Loan" as const,
              amount: increaseTotal,
              date: format(entryDate, "yyyy-MM-dd"),
              cashAmount: loan.loanIncrease?.cash,
              bankAmount: loan.loanIncrease?.bank,
              status: status,
              termId: activeTerm.id,
           });
        }

        if (decreaseTotal > 0) {
            allNewTransactions.push({
              customerName: loan.customerName!,
              type: "Loan Repayment" as const,
              amount: decreaseTotal,
              date: format(entryDate, "yyyy-MM-dd"),
              cashAmount: loan.loanDecrease?.cash,
              bankAmount: loan.loanDecrease?.bank,
              status: status,
              termId: activeTerm.id,
           });
        }
        
        if (interestTotal > 0) {
          allNewTransactions.push({
            customerName: loan.customerName!,
            type: "Interest" as const,
            amount: interestTotal,
            date: format(entryDate, "yyyy-MM-dd"),
            cashAmount: loan.calculatedInterest?.cash,
            bankAmount: loan.calculatedInterest?.bank,
            status: status,
            termId: activeTerm.id,
          });
        }
      });
    
    if (allNewTransactions.length > 0) {
      addTransactions(allNewTransactions);
    }
    if (status === 'finalized') {
      setIsFormLocked(true);
    }
  }

  const handleDeleteEntry = () => {
    if (!selectedDate) return;
    removeTransactionsByMonth(selectedDate, ['Loan', 'Loan Repayment', 'Interest']);
    setIsFormLocked(false);
    setIsDeleteDialogOpen(false);
    loadDataForDate(selectedDate);
  }
  
  const recentSubmittedDates = useMemo(() => {
    const uniqueDates = new Set<string>();
    transactions.forEach(t => {
        if (t.type === "Loan" || t.type === "Interest" || t.type === "Loan Repayment") {
            uniqueDates.add(t.date);
        }
    });
    return Array.from(uniqueDates)
      .map((dateStr) => parseISO(dateStr))
      .sort((a, b) => b.getTime() - a.getTime())
      .slice(0, 5);
  }, [transactions]);

  const totalCalculatedInterest = watchedLoans?.reduce((acc, curr) => acc + ((curr.calculatedInterest?.cash || 0) + (curr.calculatedInterest?.bank || 0)), 0) || 0;
  const totalCarryForwardLoan = watchedLoans?.reduce((acc, curr) => acc + (curr.carryForwardLoan || 0), 0) || 0;
  
  const watchedNewLoans = watchedLoans?.filter(l => (l.carryForwardLoan || 0) === 0) || [];
  const totalNewLoan = watchedNewLoans.reduce((acc, curr) => acc + ((curr.newLoan?.cash || 0) + (curr.newLoan?.bank || 0)), 0);

  const watchedExistingLoans = watchedLoans?.filter(l => (l.carryForwardLoan || 0) > 0) || [];
  const totalLoanIncrease = watchedExistingLoans.reduce((acc, curr) => acc + ((curr.loanIncrease?.cash || 0) + (curr.loanIncrease?.bank || 0)), 0);
  const totalLoanDecrease = watchedLoans?.reduce((acc, curr) => acc + ((curr.loanDecrease?.cash || 0) + (curr.loanDecrease?.bank || 0)), 0) || 0;
  const grandTotalLoan = totalCarryForwardLoan + totalNewLoan + totalLoanIncrease - totalLoanDecrease;

  const handlePrint = () => {
    document.body.classList.add('is-printing');
    window.print();
    document.body.classList.remove('is-printing');
  };

  const handleExportCSV = () => {
    if (!watchedLoans || !selectedDate) return;

    const dataToExport = watchedLoans
      .map((loan, index) => {
        const carryForwardLoan = loan.carryForwardLoan || 0;
        const newLoanTotal = (loan.newLoan?.cash || 0) + (loan.newLoan?.bank || 0);
        const increaseTotal = (loan.loanIncrease?.cash || 0) + (loan.loanIncrease?.bank || 0);
        const decreaseTotal = (loan.loanDecrease?.cash || 0) + (loan.loanDecrease?.bank || 0);
        const hasCarryForward = carryForwardLoan > 0;
        const totalLoan = hasCarryForward ? carryForwardLoan + increaseTotal - decreaseTotal : newLoanTotal;
        const interestTotal = (loan.calculatedInterest?.cash || 0) + (loan.calculatedInterest?.bank || 0);
        const netAdjustment = (hasCarryForward ? increaseTotal : newLoanTotal) - decreaseTotal;

        if (totalLoan === 0 && interestTotal === 0 && netAdjustment === 0 && carryForwardLoan === 0) return null;

        return {
          "Sr. No.": index + 1,
          "Customer Name": loan.customerName,
          "Carry Forward Loan": carryForwardLoan,
          "New Loan": newLoanTotal,
          "Loan Increase": increaseTotal,
          "Loan Decrease": decreaseTotal,
          "Net Adjustment": netAdjustment,
          "Total Loan": totalLoan,
          "Calculated Interest": interestTotal,
        };
      })
      .filter(Boolean);
    
    if (dataToExport.length === 0) {
      alert("No data to export.");
      return;
    }
      
    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `loans-${format(selectedDate, 'yyyy-MM')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const monthlyCashCredit = watchedLoans?.reduce((acc, loan) => acc + (loan.loanDecrease?.cash || 0) + (loan.calculatedInterest?.cash || 0), 0) || 0;
  const monthlyBankCredit = watchedLoans?.reduce((acc, loan) => acc + (loan.loanDecrease?.bank || 0) + (loan.calculatedInterest?.bank || 0), 0) || 0;
  const monthlyCashDebit = watchedLoans?.reduce((acc, loan) => acc + (loan.newLoan?.cash || 0) + (loan.loanIncrease?.cash || 0), 0) || 0;
  const monthlyBankDebit = watchedLoans?.reduce((acc, loan) => acc + (loan.newLoan?.bank || 0) + (loan.loanIncrease?.bank || 0), 0) || 0;
  
  const netAdjustmentTotal = watchedLoans?.reduce((acc, curr) => {
    const newLoanTotal = (curr.newLoan?.cash || 0) + (curr.newLoan?.bank || 0);
    const increaseTotal = (curr.loanIncrease?.cash || 0) + (curr.loanIncrease?.bank || 0);
    const decreaseTotal = (curr.loanDecrease?.cash || 0) + (curr.loanDecrease?.bank || 0);
    const hasCarryForward = (curr.carryForwardLoan || 0) > 0;
    
    if (hasCarryForward) {
      return acc + increaseTotal - decreaseTotal;
    }
    return acc + newLoanTotal - decreaseTotal;
  }, 0) || 0;
  
  const isFinalSubmitDisabled = isSubmitting || insufficientFunds || !selectedDate || activeTerm?.isFinalized;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 no-print">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
              <div>
                  <CardTitle className="font-headline">
                    Funds for {selectedDate ? format(selectedDate, "MMMM yyyy") : "the month"}
                  </CardTitle>
                  <CardDescription>
                      Available funds are based on closing balance from previous month.
                  </CardDescription>
              </div>
                <Button variant="outline" size="sm" onClick={handleRefresh}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Refresh
              </Button>
          </CardHeader>
          <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                  <div className="space-y-1">
                      <p className="text-muted-foreground">Funds at Start of Month</p>
                      <p className="font-medium text-lg">₹{fundsAtStartOfMonth.toLocaleString()}</p>
                  </div>
                  <div className="space-y-1">
                      <p className="text-muted-foreground">Currently Allocated</p>
                      <p className="font-medium text-lg text-red-600">-₹{currentlyAllocated.toLocaleString()}</p>
                  </div>
                  <div className={cn("space-y-1 rounded-md p-2", insufficientFunds ? "bg-red-100 dark:bg-red-900/50" : "bg-green-100 dark:bg-green-900/50")}>
                      <p className={cn("font-bold", insufficientFunds ? "text-red-700 dark:text-red-300": "text-green-700 dark:text-green-300")}>Available for Loan</p>
                      <p className={cn("font-bold text-xl", insufficientFunds ? "text-red-700 dark:text-red-400" : "text-green-700 dark:text-green-400")}>₹{liveAvailableForLoan.toLocaleString()}</p>
                  </div>
              </div>
          </CardContent>
        </Card>
       </div>
       {insufficientFunds && (
         <Alert variant="destructive" className="no-print">
           <AlertCircle className="h-4 w-4" />
           <AlertTitle>Insufficient Funds</AlertTitle>
           <AlertDescription>
             The "Available for Loan" balance is negative. You cannot finalize this entry until allocations are reduced or more funds are deposited.
           </AlertDescription>
         </Alert>
       )}
      <Card className="printable-card">
        <CardHeader>
          <div className="flex flex-col md:flex-row justify-between md:items-start gap-4">
            <div className="flex-1">
              <CardTitle className="font-headline">
                <span className="print-only">
                  Loans For {selectedDate ? format(selectedDate, "MMMM yyyy") : ""}
                </span>
                <span className="no-print">
                  Loan Entry for{" "}
                  {selectedDate ? format(selectedDate, "MMMM yyyy") : "a month"}
                </span>
              </CardTitle>
              <CardDescription className="no-print mt-2">
                Record loan transactions. A {interestRate}% interest rate is applied to carry forward loans. Save as a draft or finalize for the month.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <FormProvider {...form}>
            <form>
              <div className="mb-4 space-y-2 no-print">
                <Label>Recent Entries</Label>
                <div className="flex flex-wrap gap-2">
                  {recentSubmittedDates.map((date) => (
                    <Button
                      key={date.toISOString()}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDateChange(date)}
                    >
                      {format(date, "do MMM")}
                    </Button>
                  ))}
                  {recentSubmittedDates.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No recent entries found.
                    </p>
                  )}
                </div>
              </div>
              <div className="mb-4 no-print">
                <Label>Entry Date (Month)</Label>
                <div className="flex items-center gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant={"outline"}
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !selectedDate && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {selectedDate ? (
                          format(selectedDate, "MMMM yyyy")
                        ) : (
                          <span>Pick a month</span>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={selectedDate}
                        onSelect={handleDateChange}
                        month={selectedDate}
                        onMonthChange={setSelectedDate}
                        initialFocus
                        modifiers={{
                          finalized: date => submittedMonths.get(format(date, 'yyyy-MM')) === 'finalized',
                          draft: date => {
                            const monthStr = format(date, 'yyyy-MM');
                            return submittedMonths.has(monthStr) && submittedMonths.get(monthStr) !== 'finalized'
                          }
                        }}
                        modifiersStyles={{
                          finalized: { fontWeight: 'bold', color: 'hsl(var(--primary))' },
                          draft: { color: 'hsl(var(--accent))' } 
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

               {isFinalizedForMonth && isFormLocked && (
                <Alert variant="destructive" className="mb-4 no-print">
                    <Lock className="h-4 w-4" />
                    <AlertTitle>Entry Locked</AlertTitle>
                    <AlertDescription>
                        This entry has been finalized. Click "Edit Entry" to make changes.
                    </AlertDescription>
                </Alert>
              )}
                {activeTerm?.isFinalized && (
                   <Alert variant="destructive" className="mb-4 no-print">
                      <Lock className="h-4 w-4" />
                      <AlertTitle>Session Finalized</AlertTitle>
                      <AlertDescription>
                          The current financial session is finalized. No new entries can be made. Start a new session in settings.
                      </AlertDescription>
                  </Alert>
                )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[50px] p-2 text-center">Sr. No.</TableHead>
                    <TableHead className="p-2">Customer Name</TableHead>
                    <TableHead className="p-2 text-center print-amount">Carry Forward Loan</TableHead>
                    <TableHead className="p-2 text-center print-amount-adj">New Loan</TableHead>
                    <TableHead className="p-2 text-center print-amount-adj">Loan Increase</TableHead>
                    <TableHead className="p-2 text-center print-amount-adj">Loan Decrease</TableHead>
                    <TableHead className="p-2 text-center print-amount">Total Loan</TableHead>
                    <TableHead className="p-2 text-center print-amount">Calculated Interest</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customersLoading && (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center">Loading customers...</TableCell>
                      </TableRow>
                    )}
                  {fields.map((field, index) => (
                    <LoanRow
                      key={field.id}
                      control={form.control}
                      index={index}
                      disabled={isFormLocked || isSubmitting || activeTerm?.isFinalized}
                    />
                  ))}
                </TableBody>
                
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={2} className="text-right font-bold p-2">Totals</TableCell>
                    <TableCell className="font-bold p-2 text-center print-amount">₹{totalCarryForwardLoan.toLocaleString()}</TableCell>
                    <TableCell className="font-bold p-2 text-center print-amount-adj">
                        {`₹${totalNewLoan.toLocaleString()}`}
                    </TableCell>
                     <TableCell className="font-bold p-2 text-center print-amount-adj">
                       {(totalLoanIncrease > 0 ? `+₹${totalLoanIncrease.toLocaleString()}` : '₹0')}
                    </TableCell>
                     <TableCell className="font-bold p-2 text-center print-amount-adj">
                        {(totalLoanDecrease > 0 ? `-₹${totalLoanDecrease.toLocaleString()}` : '₹0')}
                    </TableCell>
                    <TableCell className="font-bold p-2 text-center print-amount">₹{grandTotalLoan.toLocaleString()}</TableCell>
                    <TableCell className="font-bold p-2 text-center print-amount">₹{totalCalculatedInterest.toLocaleString()}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
              <div className="mt-6 flex flex-col md:flex-row gap-2 no-print">
                {!isFormLocked && (
                  <>
                    <Button type="button" variant="outline" className="w-full md:w-auto" onClick={form.handleSubmit(data => handleSave(data, 'draft'))}>
                        <Save className="mr-2 h-4 w-4" /> Save as Draft
                    </Button>
                    <Button type="button" className="w-full md:w-auto" onClick={form.handleSubmit(data => handleSave(data, 'finalized'))} disabled={isFinalSubmitDisabled}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Final Submit
                    </Button>
                  </>
                )}
                 {isFormLocked && isFinalizedForMonth && (
                    <>
                      <Button type="button" variant="secondary" className="w-full md:w-auto" onClick={() => setIsFormLocked(false)}>
                          <Edit className="mr-2 h-4 w-4" /> Edit Entry
                      </Button>
                      <Button type="button" variant="destructive" className="w-full md:w-auto" onClick={() => setIsDeleteDialogOpen(true)} disabled={!canDelete}>
                          <Trash2 className="mr-2 h-4 w-4" /> Delete Entry
                      </Button>
                    </>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="w-full md:w-auto"
                  onClick={handlePrint}
                >
                  <Printer className="mr-2 h-4 w-4" /> Download PDF
                </Button>
                 <Button
                  type="button"
                  variant="outline"
                  className="w-full md:w-auto"
                  onClick={handleExportCSV}
                >
                  <FileDown className="mr-2 h-4 w-4" /> Export as CSV
                </Button>
              </div>
            </form>
          </FormProvider>
        </CardContent>
      </Card>

      <Card className="no-print">
        <CardHeader>
          <CardTitle className="font-headline">Current Month Totals</CardTitle>
          <CardDescription>
            Live summary of totals for the current entry.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="space-y-1 rounded-md bg-muted p-4">
              <p className="text-muted-foreground">Carry Forward</p>
              <p className="font-bold text-xl">₹{totalCarryForwardLoan.toLocaleString()}</p>
            </div>
             <div className="space-y-1 rounded-md bg-muted p-4">
              <p className="text-muted-foreground">New Loan</p>
              <p className="font-bold text-xl">₹{totalNewLoan.toLocaleString()}</p>
            </div>
             <div className="space-y-1 rounded-md bg-muted p-4">
              <p className="text-muted-foreground">Loan Increase</p>
              <p className="font-bold text-xl text-green-600">+₹{totalLoanIncrease.toLocaleString()}</p>
            </div>
             <div className="space-y-1 rounded-md bg-muted p-4">
              <p className="text-muted-foreground">Loan Decrease</p>
              <p className="font-bold text-xl text-red-600">-₹{totalLoanDecrease.toLocaleString()}</p>
            </div>
            <div className="space-y-1 rounded-md bg-primary/10 p-4">
              <p className="text-primary">Grand Total Loan</p>
              <p className="font-bold text-xl text-primary">₹{grandTotalLoan.toLocaleString()}</p>
            </div>
             <div className="space-y-1 rounded-md bg-accent/20 p-4">
              <p className="text-accent">Total Interest</p>
              <p className="font-bold text-xl text-accent">₹{totalCalculatedInterest.toLocaleString()}</p>
            </div>
            <div className="space-y-1 rounded-md bg-green-100 dark:bg-green-900/50 p-4">
                <p className="text-green-700 dark:text-green-300">Total Received (Credit)</p>
                <p className="font-bold text-xl text-green-700 dark:text-green-300">₹{(monthlyCashCredit + monthlyBankCredit).toLocaleString()}</p>
                <div className="text-xs space-y-0.5 text-green-700/80 dark:text-green-300/80">
                  <p>Cash: ₹{monthlyCashCredit.toLocaleString()}</p>
                  <p>Bank: ₹{monthlyBankCredit.toLocaleString()}</p>
                </div>
            </div>
            <div className="space-y-1 rounded-md bg-red-100 dark:bg-red-900/50 p-4">
                <p className="text-red-700 dark:text-red-300">Total Paid Out (Debit)</p>
                <p className="font-bold text-xl text-red-700 dark:text-red-300">₹{(monthlyCashDebit + monthlyBankDebit).toLocaleString()}</p>
                <div className="text-xs space-y-0.5 text-red-700/80 dark:text-red-300/80">
                  <p>Cash: ₹{monthlyCashDebit.toLocaleString()}</p>
                  <p>Bank: ₹{monthlyBankDebit.toLocaleString()}</p>
                </div>
            </div>
          </div>
        </CardContent>
      </Card>
      
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the loan entry for {selectedDate ? format(selectedDate, "MMMM yyyy") : 'the selected month'} and remove all associated transactions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteEntry}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
