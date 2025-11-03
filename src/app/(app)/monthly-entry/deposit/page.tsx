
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
import { useForm, useFieldArray, useWatch, Control } from "react-hook-form";
import { depositSchema } from "@/lib/schemas";
import { type Customer, type Transaction } from "@/lib/data";
import { format, parseISO, startOfMonth, endOfMonth, isWithinInterval, isSameMonth } from "date-fns";
import { PlusCircle, CalendarIcon, Lock, Printer, Edit, Trash2, Save, FileDown } from "lucide-react";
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
import { useTransactionStore } from "@/store/transaction-store";
import { motion } from "framer-motion";
import { useTermStoreContext } from "@/store/term-store";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection } from "firebase/firestore";
import Papa from "papaparse";


type FormValues = {
  deposits: (Partial<z.infer<typeof depositSchema>> & { 
    customerId: string, 
    customerName: string,
    paymentMethod: 'cash' | 'bank' | 'split'
  })[];
};

function DepositRow({ control, index, disabled }: { control: Control<FormValues>; index: number; disabled: boolean }) {
  const paymentMethod = useWatch({
    control,
    name: `deposits.${index}.paymentMethod`,
  });
  const cashAmount = useWatch({ control, name: `deposits.${index}.cashAmount` });
  const bankAmount = useWatch({ control, name: `deposits.${index}.bankAmount` });
  const totalAmount = (cashAmount || 0) + (bankAmount || 0);

  return (
    <TableRow className={cn(totalAmount === 0 && 'print-hide')}>
      <TableCell className="p-2 font-medium text-center w-[50px]">{index + 1}</TableCell>
      <TableCell className="p-2">
        <FormField
          control={control}
          name={`deposits.${index}.customerName`}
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
          name={`deposits.${index}.customerId`}
          render={({ field }) => <Input type="hidden" {...field} />}
        />
      </TableCell>
      <TableCell className="p-2">
         <FormField
          control={control}
          name={`deposits.${index}.paymentMethod`}
          render={({ field }) => (
            <FormItem>
               <Select onValueChange={field.onChange} value={field.value} disabled={disabled}>
                <FormControl>
                  <SelectTrigger className="no-print">
                    <SelectValue placeholder="Select method" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank Transfer</SelectItem>
                  <SelectItem value="split">Split</SelectItem>
                </SelectContent>
              </Select>
              <div className="print-only capitalize">{field.value}</div>
              <FormMessage />
            </FormItem>
          )}
        />
      </TableCell>
      <TableCell className="p-2 print-amount text-right">
        <div className="flex flex-col md:flex-row gap-2">
            {(paymentMethod === 'cash' || paymentMethod === 'split') && <FormField
              control={control}
              name={`deposits.${index}.cashAmount`}
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="relative">
                      <Input
                        type="number"
                        placeholder="Cash"
                        {...field}
                        value={field.value ?? ""}
                        onChange={(e) => {
                          const value = e.target.value;
                          field.onChange(value === "" ? undefined : parseFloat(value));
                        }}
                        disabled={disabled}
                        className="text-right"
                      />
                      <span className="print-only text-xs absolute bottom-1 right-1 text-muted-foreground">cash</span>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />}
            {(paymentMethod === 'bank' || paymentMethod === 'split') && <FormField
              control={control}
              name={`deposits.${index}.bankAmount`}
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <div className="relative">
                      <Input
                        type="number"
                        placeholder="Bank"
                        {...field}
                        value={field.value ?? ""}
                         onChange={(e) => {
                          const value = e.target.value;
                          field.onChange(value === "" ? undefined : parseFloat(value));
                        }}
                        disabled={disabled}
                        className="text-right"
                      />
                      <span className="print-only text-xs absolute bottom-1 right-1 text-muted-foreground">bank</span>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />}
        </div>
      </TableCell>
    </TableRow>
  );
}


export default function DepositPage() {
  const {
    transactions,
    addTransactions,
    removeTransactionsByMonth,
  } = useTransactionStore();

  const firestore = useFirestore();
  const customersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, "customers");
  }, [firestore]);
  const { data: customers, isLoading: customersLoading } = useCollection<Customer>(customersQuery);

  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [isFormLocked, setIsFormLocked] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const { activeTerm } = useTermStoreContext();
  
  const defaultFormValues = useMemo(() => {
      if (!customers) return { deposits: [] };
      return {
        deposits: customers.map((c) => ({
          customerId: c.id,
          customerName: c.name,
          paymentMethod: 'cash' as const,
          cashAmount: undefined,
          bankAmount: undefined,
        })),
      }
    }, [customers]);

  useEffect(() => {
    setSelectedDate(new Date());
  }, []);

  const submittedMonths = useMemo(() => {
    const months = new Map<string, 'draft' | 'finalized'>();
    transactions.forEach(t => {
       if(t.type === 'Deposit') {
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
  
  const form = useForm<FormValues>({
    defaultValues: defaultFormValues,
  });

  const watchedDeposits = useWatch({
    control: form.control,
    name: "deposits",
  });
  
  const loadDataForDate = useCallback((date: Date) => {
    if (!customers) return;
    const monthStr = format(date, 'yyyy-MM');
    const monthStatus = submittedMonths.get(monthStr);
    
    // Lock form if the active term is finalized
    setIsFormLocked(activeTerm?.isFinalized || monthStatus === 'finalized');

    const monthStart = startOfMonth(date);
    const monthEnd = endOfMonth(date);

    const transactionsForMonth = transactions.filter(t => {
        const txDate = parseISO(t.date);
        return isWithinInterval(txDate, { start: monthStart, end: monthEnd }) && t.type === 'Deposit';
    });
    
    if (transactionsForMonth.length > 0) {
       const newFormValues = customers.map(c => {
         const customerTx = transactionsForMonth.find(tx => tx.customerName === c.name);
         let paymentMethod: 'cash' | 'bank' | 'split' = 'cash';
         if ((customerTx?.cashAmount || 0) > 0 && (customerTx?.bankAmount || 0) > 0) {
           paymentMethod = 'split';
         } else if ((customerTx?.bankAmount || 0) > 0) {
            paymentMethod = 'bank';
         }

         return {
           customerId: c.id,
           customerName: c.name,
           paymentMethod: paymentMethod,
           cashAmount: customerTx?.cashAmount,
           bankAmount: customerTx?.bankAmount,
         };
       });
       form.reset({ deposits: newFormValues });
    } else {
        form.reset(defaultFormValues);
    }
  }, [transactions, submittedMonths, defaultFormValues, form, activeTerm, customers]);

  useEffect(() => {
    if (selectedDate && customers) {
      loadDataForDate(selectedDate);
    }
  }, [selectedDate, customers, loadDataForDate]); 


  const recentSubmittedDates = useMemo(() => {
    const uniqueDates = new Set<string>();
    transactions.forEach(t => {
        if (t.type === 'Deposit') {
            uniqueDates.add(t.date);
        }
    });
    return Array.from(uniqueDates)
      .map(dateStr => parseISO(dateStr))
      .sort((a, b) => b.getTime() - a.getTime())
      .slice(0, 5);
  }, [transactions]);

  const { fields } = useFieldArray({
    control: form.control,
    name: "deposits",
  });
  
  const isFinalizedForMonth = useMemo(() => {
    if (!selectedDate) return false;
    return submittedMonths.get(format(selectedDate, 'yyyy-MM')) === 'finalized';
  }, [selectedDate, submittedMonths]);
  
  const canDelete = useMemo(() => {
    if (!selectedDate) return false;
    return isSameMonth(selectedDate, new Date());
  }, [selectedDate]);


  function handleSave(data: FormValues, status: 'draft' | 'finalized') {
    if (!selectedDate) return;
    if (!activeTerm || activeTerm.isFinalized) {
        alert("There is no active session or it has been finalized. Please start a new session in settings.");
        return;
    }
    const entryDate = selectedDate;
    
    removeTransactionsByMonth(entryDate, "Deposit");

    const newTransactions = data.deposits
      .filter(d => (d.cashAmount || 0) + (d.bankAmount || 0) > 0)
      .map((deposit): Omit<Transaction, "id"> => {
        let cash = deposit.cashAmount || 0;
        let bank = deposit.bankAmount || 0;

        if (deposit.paymentMethod === 'cash') {
            bank = 0;
        } else if (deposit.paymentMethod === 'bank') {
            cash = 0;
        }

        const totalAmount = cash + bank;
        
        return {
          customerName: deposit.customerName!,
          type: "Deposit" as const,
          amount: totalAmount,
          date: format(entryDate, "yyyy-MM-dd"),
          cashAmount: cash,
          bankAmount: bank,
          status: status,
          termId: activeTerm.id,
        };
      });
      
    if (newTransactions.length > 0) {
      addTransactions(newTransactions);
    }
    
    if (status === 'finalized') {
        setIsFormLocked(true);
    }
  }

  const handleDeleteEntry = () => {
    if (!selectedDate) return;
    removeTransactionsByMonth(selectedDate, 'Deposit');
    setIsFormLocked(false);
    setIsDeleteDialogOpen(false);
    loadDataForDate(selectedDate);
  };

  const totalCash = watchedDeposits?.reduce((acc, curr) => acc + (curr.paymentMethod === 'bank' ? 0 : (curr.cashAmount || 0)), 0) || 0;
  const totalBank = watchedDeposits?.reduce((acc, curr) => acc + (curr.paymentMethod === 'cash' ? 0 : (curr.bankAmount || 0)), 0) || 0;
  const grandTotal = totalCash + totalBank;
  
  const handlePrint = () => {
    document.body.classList.add('is-printing');
    window.print();
    document.body.classList.remove('is-printing');
  };

  const handleExportCSV = () => {
    if (!watchedDeposits || !selectedDate) return;

    const dataToExport = watchedDeposits
      .map((deposit, index) => {
        const totalAmount = (deposit.cashAmount || 0) + (deposit.bankAmount || 0);
        if (totalAmount === 0) return null;

        return {
          "Sr. No.": index + 1,
          "Customer Name": deposit.customerName,
          "Payment Method": deposit.paymentMethod,
          "Cash Amount": deposit.cashAmount || 0,
          "Bank Amount": deposit.bankAmount || 0,
          "Total Amount": totalAmount,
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
    link.setAttribute('download', `deposits-${format(selectedDate, 'yyyy-MM')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  return (
    <div className="space-y-6">
      <Card className="no-print">
        <CardContent className="pt-6">
           <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
              <div className="space-y-2">
                <Label>Recent Entries</Label>
                <div className="flex flex-wrap gap-2">
                  {recentSubmittedDates.map(date => (
                    <Button
                      key={date.toISOString()}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedDate(date);
                      }}
                    >
                      {format(date, "do MMM")}
                    </Button>
                  ))}
                  {recentSubmittedDates.length === 0 && <p className="text-sm text-muted-foreground">No recent entries found.</p>}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Entry Date (Month)</Label>
                  <div className="flex items-center gap-2">
                    <Popover>
                      <PopoverTrigger asChild>
                          <Button
                            variant={"outline"}
                            className={cn(
                              "w-full justify-start text-left font-normal",
                              !selectedDate && "text-muted-foreground",
                            )}
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {selectedDate ? format(selectedDate, "MMMM yyyy") : <span>Pick a month</span>}
                          </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={selectedDate}
                          onSelect={setSelectedDate}
                          month={selectedDate}
                          onMonthChange={setSelectedDate}
                          initialFocus
                          modifiers={{ 
                            finalized: date => submittedMonths.get(format(date, 'yyyy-MM')) === 'finalized',
                            draft: date => submittedMonths.get(format(date, 'yyyy-MM')) === 'draft',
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
            </div>
        </CardContent>
      </Card>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
        <Card className="printable-card">
          <CardHeader>
            <CardTitle className="font-headline">
              <span className="print-only">Deposit For {selectedDate ? format(selectedDate, "MMMM yyyy") : ''}</span>
              <span className="no-print">Deposit Entry for {selectedDate ? format(selectedDate, "MMMM yyyy") : 'a month'}</span>
            </CardTitle>
            <CardDescription className="no-print">
              Record new deposit transactions for each customer. Save as a draft or finalize the entry for the month.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form>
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
                      <TableHead className="p-2">Payment Method</TableHead>
                      <TableHead className="p-2 text-right">Deposit Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customersLoading && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center">Loading customers...</TableCell>
                      </TableRow>
                    )}
                    {fields.map((field, index) => (
                      <DepositRow
                        key={field.id}
                        control={form.control}
                        index={index}
                        disabled={isFormLocked}
                      />
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={3} className="text-right font-medium p-2">Total Cash</TableCell>
                      <TableCell className="font-medium p-2 text-right print-amount">₹{totalCash.toLocaleString()}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={3} className="text-right font-medium p-2">Total Bank Transfer</TableCell>
                      <TableCell className="font-medium p-2 text-right print-amount">₹{totalBank.toLocaleString()}</TableCell>

                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={3} className="text-right font-bold text-lg p-2">Total deposit</TableCell>
                      <TableCell className="font-bold text-lg p-2 text-right print-amount">₹{grandTotal.toLocaleString()}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
                <div className="mt-6 flex flex-col md:flex-row gap-2 no-print">
                  {!isFormLocked && (
                    <>
                      <Button type="button" variant="outline" className="w-full md:w-auto" onClick={form.handleSubmit(data => handleSave(data, 'draft'))}>
                          <Save className="mr-2 h-4 w-4" /> Save as Draft
                      </Button>
                      <Button type="button" className="w-full md:w-auto" onClick={form.handleSubmit(data => handleSave(data, 'finalized'))} disabled={!selectedDate || activeTerm?.isFinalized}>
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
                  <Button type="button" variant="outline" className="w-full md:w-auto" onClick={handlePrint}>
                    <Printer className="mr-2 h-4 w-4" /> Download PDF
                  </Button>
                  <Button type="button" variant="outline" className="w-full md:w-auto" onClick={handleExportCSV}>
                    <FileDown className="mr-2 h-4 w-4" /> Export as CSV
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </motion.div>
      
       <Card className="no-print">
        <CardHeader>
          <CardTitle className="font-headline">Current Month Totals</CardTitle>
          <CardDescription>
            Live summary of totals for the current entry.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="space-y-1 rounded-md bg-muted p-4">
              <p className="text-muted-foreground">Total Cash</p>
              <p className="font-bold text-xl">₹{totalCash.toLocaleString()}</p>
            </div>
            <div className="space-y-1 rounded-md bg-muted p-4">
              <p className="text-muted-foreground">Total Bank Transfer</p>
              <p className="font-bold text-xl">₹{totalBank.toLocaleString()}</p>
            </div>
            <div className="space-y-1 rounded-md bg-primary/10 p-4">
              <p className="text-primary">Grand Total Deposit</p>
              <p className="font-bold text-xl text-primary">₹{grandTotal.toLocaleString()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the deposit entry for {selectedDate ? format(selectedDate, "MMMM yyyy") : 'the selected month'} and remove all associated transactions.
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
