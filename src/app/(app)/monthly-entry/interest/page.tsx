
"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import { customers, type Transaction } from "@/lib/data";
import { Info, Lock, Percent } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useTransactionStore } from "@/store/transaction-store";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type CustomerInterest = {
  customerId: string;
  customerName: string;
  totalInterest: number;
  transactions: Transaction[];
};

export default function InterestPage() {
  const transactions = useTransactionStore((state) => state.transactions);
  const { user } = useAuth();
  const router = useRouter();

  const customerInterestData: CustomerInterest[] = useMemo(() => {
    const data: CustomerInterest[] = customers.map(customer => {
      const customerTransactions = transactions
        .filter(t => t.customerName === customer.name && t.type === "Interest")
        .sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime());
        
      const totalInterest = customerTransactions.reduce((acc, t) => acc + t.amount, 0);

      return {
        customerId: customer.id,
        customerName: customer.name,
        totalInterest,
        transactions: customerTransactions,
      };
    });

    return data.filter(c => c.totalInterest > 0).sort((a, b) => b.totalInterest - a.totalInterest);
  }, [transactions]);

  const grandTotalInterest = useMemo(() => {
    return customerInterestData.reduce((acc, curr) => acc + curr.totalInterest, 0);
  }, [customerInterestData]);

  return (
    <div className="space-y-6">
      <Card className="bg-primary/10 border-primary/20">
        <CardHeader className="flex flex-row items-start gap-4">
          <Info className="w-6 h-6 text-primary mt-1" />
          <div>
            <CardTitle className="font-headline text-primary">Automated Interest Tracking</CardTitle>
            <CardDescription className="text-foreground/80">
              Interest is calculated and recorded automatically based on deposit and
              loan data. No manual entry is required. This page summarizes all interest transactions.
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
      
      <Card>
        <CardHeader>
            <div className="flex justify-between items-start">
                <div>
                    <CardTitle className="font-headline">All-Time Interest Summary</CardTitle>
                    <CardDescription>
                        Total interest calculated for each customer.
                    </CardDescription>
                </div>
                <div className="flex items-center gap-4 text-right">
                    <div>
                        <p className="text-sm text-muted-foreground">Grand Total Interest</p>
                        <p className="text-2xl font-bold font-headline">₹{grandTotalInterest.toLocaleString()}</p>
                    </div>
                     <Percent className="h-8 w-8 text-muted-foreground" />
                </div>
            </div>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Customer</TableHead>
                        <TableHead>Last Transaction Date</TableHead>
                        <TableHead className="text-right">Total Interest</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {customerInterestData.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={3} className="text-center text-muted-foreground">
                                No interest records found.
                            </TableCell>
                        </TableRow>
                    )}
                    {customerInterestData.map((customer) => (
                        <TableRow key={customer.customerId}>
                            <TableCell className="font-medium">{customer.customerName}</TableCell>
                            <TableCell>{customer.transactions.length > 0 ? format(parseISO(customer.transactions[0].date), "PPP") : 'N/A'}</TableCell>
                            <TableCell className="text-right font-medium">₹{customer.totalInterest.toLocaleString()}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
                 <TableFooter>
                    <TableRow>
                        <TableCell colSpan={2} className="text-right font-bold text-lg">Grand Total</TableCell>
                        <TableCell className="text-right font-bold text-lg">₹{grandTotalInterest.toLocaleString()}</TableCell>
                    </TableRow>
                </TableFooter>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}

    