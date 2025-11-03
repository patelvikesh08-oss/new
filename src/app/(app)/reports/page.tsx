
"use client";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { customers } from "@/lib/data";
import { useMemo, useState, useEffect } from "react";
import { isBefore, parseISO, format, startOfMonth, isWithinInterval, endOfMonth, isAfter, getYear, addYears, subYears, startOfYear, endOfYear } from "date-fns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter
} from "@/components/ui/table";
import { useTransactionStore } from "@/store/transaction-store";
import { Button } from "@/components/ui/button";
import { ChevronsUpDown, Printer, PiggyBank, Landmark, CircleDollarSign, Percent, Scale, Wallet, Banknote, Lock, Users, FileDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useTermStoreContext } from "@/store/term-store";
import Papa from "papaparse";


type MonthlyReportData = {
  customerName: string;
  deposit: number;
  carryFwdLoan: number;
  loanAdjustment: {
    amount: number;
    type: 'net' | 'new' | 'increase' | 'decrease';
  };
  totalLoan: number;
  interest: number;
};

type ReportTotals = {
    deposit: number;
    carryFwdLoan: number;
    loanAdjustment: number;
    totalLoan: number;
    interest: number;
    loanGiven: number;
    loanRecovery: number;
    totalReceived: number;
}

type MonthlyReport = {
    month: string;
    data: MonthlyReportData[];
    totals: ReportTotals;
    previousMonthBalance: ReportTotals;
    runningTotalBalance: ReportTotals;
}

type AllTimeReportData = {
  customerName: string;
  totalDeposit: number;
  totalLoanGiven: number;
  totalLoanRepaid: number;
  outstandingLoan: number;
  totalInterest: number;
};

type LedgerEntry = {
    month: string;
    customerName: string;
    deposit: number;
    carryFwdLoan: number;
    loanAdjustment: {
        amount: number;
        type: 'net' | 'new' | 'increase' | 'decrease';
    };
    totalLoan: number;
    interest: number;
};


export default function ReportsPage() {
  const allTransactions = useTransactionStore((state) => state.transactions);
  const { activeTerm } = useTermStoreContext();
  
  const [openAccordionItem, setOpenAccordionItem] = useState<string | undefined>();
  const { user } = useAuth();
  const router = useRouter();
  
  const transactionsInDateRange = useMemo(() => {
    if (!activeTerm) {
      return allTransactions;
    }
    const { startDate, endDate } = activeTerm;
    const start = new Date(startDate);
    const end = endDate ? new Date(endDate) : new Date(); // If no end date, use today

    return allTransactions.filter(t => {
      const tDate = parseISO(t.date);
      return isWithinInterval(tDate, { start, end });
    });
  }, [activeTerm, allTransactions]);


 const allMonthlyReports: MonthlyReport[] = useMemo(() => {
    const transactionsToProcess = transactionsInDateRange;
    if (transactionsToProcess.length === 0) {
      return [];
    }
    
    const absoluteStartDate = activeTerm ? new Date(activeTerm.startDate) : startOfYear(parseISO(transactionsToProcess[0].date));

    const transactionsByMonth: { [key: string]: typeof allTransactions } = {};
    transactionsToProcess.forEach(t => {
      const monthKey = format(parseISO(t.date), 'yyyy-MM');
      if (!transactionsByMonth[monthKey]) {
        transactionsByMonth[monthKey] = [];
      }
      transactionsByMonth[monthKey].push(t);
    });

    const sortedMonths = Object.keys(transactionsByMonth).sort();
    
    let cumulativeTotals: ReportTotals = {
        deposit: 0, carryFwdLoan: 0, loanAdjustment: 0, totalLoan: 0, 
        interest: 0, loanGiven: 0, loanRecovery: 0, totalReceived: 0
    };

    // Calculate opening balance
    const openingBalanceTransactions = allTransactions.filter(t => isBefore(parseISO(t.date), absoluteStartDate));
    const openingDeposit = openingBalanceTransactions.filter(t => t.type === 'Deposit').reduce((sum, t) => sum + t.amount, 0);
    const openingInterest = openingBalanceTransactions.filter(t => t.type === 'Interest').reduce((sum, t) => sum + t.amount, 0);
    const openingLoanGiven = openingBalanceTransactions.filter(t => t.type === 'Loan').reduce((sum, t) => sum + t.amount, 0);
    const openingLoanRecovery = openingBalanceTransactions.filter(t => t.type === 'Loan Repayment').reduce((sum, t) => sum + t.amount, 0);
    
    cumulativeTotals = {
      deposit: openingDeposit,
      interest: openingInterest,
      loanGiven: openingLoanGiven,
      loanRecovery: openingLoanRecovery,
      totalLoan: openingLoanGiven - openingLoanRecovery,
      totalReceived: openingDeposit + openingInterest + openingLoanRecovery - openingLoanGiven,
      carryFwdLoan: 0, // this is calculated per-customer, not a simple total
      loanAdjustment: 0,
    };


    const reports = sortedMonths.map(monthKey => {
      const monthDate = parseISO(`${monthKey}-01`);
      const monthStart = startOfMonth(monthDate);
      const monthlyTransactions = transactionsByMonth[monthKey];

      const previousBalance = { ...cumulativeTotals };

      const reportData: MonthlyReportData[] = customers.map(customer => {
        let carryFwdLoan = 0;
        allTransactions
          .filter(t => t.customerName === customer.name && isBefore(parseISO(t.date), monthStart))
          .sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime())
          .forEach(t => {
            if (t.type === 'Loan') carryFwdLoan += t.amount;
            else if (t.type === 'Loan Repayment') carryFwdLoan -= t.amount;
          });

        const transactionsForMonth = monthlyTransactions.filter(t => t.customerName === customer.name);

        const deposit = transactionsForMonth
          .filter(t => t.type === 'Deposit')
          .reduce((acc, t) => acc + t.amount, 0);

        const newLoansAndIncreases = transactionsForMonth
          .filter(t => t.type === 'Loan')
          .reduce((acc, t) => acc + t.amount, 0);

        const decreases = transactionsForMonth
          .filter(t => t.type === 'Loan Repayment')
          .reduce((acc, t) => acc + t.amount, 0);

        const netAdjustment = newLoansAndIncreases - decreases;
        
        let adjustmentType: MonthlyReportData['loanAdjustment']['type'] = 'net';
        if (newLoansAndIncreases > 0 && decreases === 0) {
          adjustmentType = carryFwdLoan > 0 ? 'increase' : 'new';
        } else if (newLoansAndIncreases === 0 && decreases > 0) {
          adjustmentType = 'decrease';
        }
        
        const totalLoan = carryFwdLoan + netAdjustment;
        
        const interest = transactionsForMonth
          .filter(t => t.type === 'Interest')
          .reduce((acc, t) => acc + t.amount, 0);

        return {
          customerName: customer.name,
          deposit,
          carryFwdLoan,
          loanAdjustment: { amount: netAdjustment, type: adjustmentType },
          totalLoan,
          interest,
        };
      }).filter(d => d.deposit > 0 || d.carryFwdLoan > 0 || d.loanAdjustment.amount !== 0 || d.interest > 0);
      
      const totalDeposit = reportData.reduce((acc, curr) => acc + curr.deposit, 0);
      const totalInterest = reportData.reduce((acc, curr) => acc + curr.interest, 0);

      const monthlyLoansGiven = monthlyTransactions
        .filter(t => t.type === 'Loan')
        .reduce((acc, t) => acc + t.amount, 0);
      
      const monthlyLoanRecovery = monthlyTransactions
        .filter(t => t.type === 'Loan Repayment')
        .reduce((acc, t) => acc + t.amount, 0);

      const totals = reportData.reduce(
        (acc, curr) => {
          acc.deposit += curr.deposit;
          acc.carryFwdLoan += curr.carryFwdLoan;
          acc.loanAdjustment += curr.loanAdjustment.amount;
          acc.totalLoan += curr.totalLoan;
          acc.interest += curr.interest;
          return acc;
        },
        { deposit: 0, carryFwdLoan: 0, loanAdjustment: 0, totalLoan: 0, interest: 0 }
      );
      
      const monthlyTotals: ReportTotals = {
          ...totals,
          loanGiven: monthlyLoansGiven,
          loanRecovery: monthlyLoanRecovery,
          totalReceived: totalDeposit + totalInterest + monthlyLoanRecovery,
      };

      cumulativeTotals.deposit += totalDeposit;
      cumulativeTotals.interest += totalInterest;
      
      const outstandingLoanAtMonthEnd = allTransactions
        .filter(t => !isAfter(parseISO(t.date), endOfMonth(monthDate)))
        .reduce((acc, t) => {
          if (t.type === 'Loan') return acc + t.amount;
          if (t.type === 'Loan Repayment') return acc - t.amount;
          return acc;
        }, 0);
        
      const allLoanRecoveriesToDate = allTransactions
        .filter(t => t.type === 'Loan Repayment' && !isAfter(parseISO(t.date), endOfMonth(monthDate)))
        .reduce((acc, t) => acc + t.amount, 0);

      const totalReceivedToDate = allTransactions
        .filter(t => (t.type === 'Deposit' || t.type === 'Interest' || t.type === 'Loan Repayment') && !isAfter(parseISO(t.date), endOfMonth(monthDate)))
        .reduce((acc, t) => acc + t.amount, 0);

      const totalLoanGivenToDate = allTransactions.filter(t => t.type === 'Loan' && !isAfter(parseISO(t.date), endOfMonth(monthDate))).reduce((acc, t) => acc + t.amount, 0);

      cumulativeTotals.totalLoan = outstandingLoanAtMonthEnd;
      cumulativeTotals.loanGiven = totalLoanGivenToDate;
      cumulativeTotals.loanRecovery = allLoanRecoveriesToDate;
      cumulativeTotals.totalReceived = totalReceivedToDate - cumulativeTotals.loanGiven;
      
      const monthlyClosingBalance = previousBalance.totalReceived + monthlyTotals.totalReceived - monthlyTotals.loanGiven;

      return {
        month: format(monthDate, 'MMMM yyyy'),
        data: reportData,
        totals: {
            ...monthlyTotals,
            totalLoan: outstandingLoanAtMonthEnd,
            totalReceived: monthlyClosingBalance,
            loanGiven: monthlyTotals.loanGiven,
            loanRecovery: monthlyTotals.loanRecovery,
            deposit: totalDeposit,
            interest: totalInterest,
        },
        previousMonthBalance: previousBalance,
        runningTotalBalance: { ...cumulativeTotals }
      };
    });
    
    if (reports.length > 0 && !openAccordionItem) {
      setOpenAccordionItem(reports[0].month);
    }

    return reports;
  }, [transactionsInDateRange, customers, openAccordionItem, allTransactions, activeTerm]);
  
  const allTimeReportData: AllTimeReportData[] = useMemo(() => {
    return customers.map(customer => {
        const customerTransactions = transactionsInDateRange.filter(t => t.customerName === customer.name);
        const totalDeposit = customerTransactions.filter(t => t.type === 'Deposit').reduce((acc, t) => acc + t.amount, 0);
        const totalLoanGiven = customerTransactions.filter(t => t.type === 'Loan').reduce((acc, t) => acc + t.amount, 0);
        const totalLoanRepaid = customerTransactions.filter(t => t.type === 'Loan Repayment').reduce((acc, t) => acc + t.amount, 0);
        const outstandingLoan = totalLoanGiven - totalLoanRepaid;
        const totalInterest = customerTransactions.filter(t => t.type === 'Interest').reduce((acc, t) => acc + t.amount, 0);
        return {
          customerName: customer.name,
          totalDeposit,
          totalLoanGiven,
          totalLoanRepaid,
          outstandingLoan,
          totalInterest,
        }
      }).filter(d => d.totalDeposit > 0 || d.totalLoanGiven > 0 || d.totalLoanRepaid > 0 || d.outstandingLoan > 0 || d.totalInterest > 0);

  }, [transactionsInDateRange, customers]);
  
  const { allTimeReportTotals, finalBalance, totalInCash, totalInBank, perCustomerShare } = useMemo(() => {
    const totals = allTimeReportData.reduce((acc, curr) => {
      acc.totalDeposit += curr.totalDeposit;
      acc.totalLoanGiven += curr.totalLoanGiven;
      acc.totalLoanRepaid += curr.totalLoanRepaid;
      acc.outstandingLoan += curr.outstandingLoan;
      acc.totalInterest += curr.totalInterest;
      return acc;
    }, { totalDeposit: 0, totalLoanGiven: 0, totalLoanRepaid: 0, outstandingLoan: 0, totalInterest: 0 });
    
    const netBalance = (totals.totalDeposit + totals.totalInterest + totals.totalLoanRepaid) - totals.totalLoanGiven;

    const finalBal = totals.totalDeposit + totals.totalInterest + totals.totalLoanRepaid;
    
    let cash = 0;
    let bank = 0;
    transactionsInDateRange.forEach(t => {
        const cashAmount = t.cashAmount || 0;
        const bankAmount = t.bankAmount || 0;
        if (t.type === 'Deposit' || t.type === 'Interest' || t.type === 'Loan Repayment') {
            cash += cashAmount;
            bank += bankAmount;
        } else if (t.type === 'Loan') {
            cash -= cashAmount;
            bank -= bankAmount;
        }
    });

    const share = customers.length > 0 ? (totals.totalDeposit + totals.outstandingLoan) / customers.length : 0;

    return { 
      allTimeReportTotals: { ...totals, totalReceived: netBalance },
      finalBalance: finalBal,
      totalInCash: cash,
      totalInBank: bank,
      perCustomerShare: share,
    };
  }, [allTimeReportData, transactionsInDateRange, customers]);

  const renderAdjustment = (adjustment: MonthlyReportData['loanAdjustment']) => {
    if (adjustment.amount === 0) return "-";
    
    const formattedAmount = `₹${Math.abs(adjustment.amount).toLocaleString()}`;

    switch (adjustment.type) {
      case 'new':
        return <span className="text-green-500">New: {formattedAmount}</span>;
      case 'increase':
        return <span className="text-green-500">Inc: +{formattedAmount}</span>;
      case 'decrease':
        return <span className="text-red-500">Dec: -{formattedAmount}</span>;
      default: // 'net'
        return <span>{adjustment.amount > 0 ? `+${formattedAmount}` : `-${formattedAmount}`}</span>;
    }
  };

  const handlePrint = () => {
    document.body.classList.add('is-printing');
    window.print();
    document.body.classList.remove('is-printing');
  };

  const handleExportCSV = (type: 'all-time' | 'monthly' | 'ledger', month?: string) => {
    let data: any[] = [];
    let filename = `report-${format(new Date(), 'yyyy-MM-dd')}.csv`;

    if (type === 'all-time') {
      data = allTimeReportData.map((d, i) => ({
        "Sr. No.": i + 1,
        "Customer Name": d.customerName,
        "Total Deposit": d.totalDeposit,
        "Total Loan Given": d.totalLoanGiven,
        "Total Loan Repaid": d.totalLoanRepaid,
        "Outstanding Loan": d.outstandingLoan,
        "Total Interest": d.totalInterest,
      }));
      filename = `session-summary-${reportTitle.replace(/ /g, '_').toLowerCase()}.csv`;
    } else if (type === 'monthly' && month) {
      const report = allMonthlyReports.find(r => r.month === month);
      if (report) {
        data = report.data.map((d, i) => ({
          "Sr. No.": i + 1,
          "Customer Name": d.customerName,
          "Deposit": d.deposit,
          "Carry Fwd Loan": d.carryFwdLoan,
          "New Loan/Adj.": d.loanAdjustment.amount,
          "Total Loan": d.totalLoan,
          "Interest": d.interest,
        }));
        filename = `monthly-report-${month.replace(/ /g, '_').toLowerCase()}.csv`;
      }
    } else if (type === 'ledger') {
        allMonthlyReports.forEach(report => {
            data.push({ "Month": `Ledger for ${report.month}` });
            report.data.forEach((d, i) => {
                data.push({
                    "Sr. No.": i + 1,
                    "Customer Name": d.customerName,
                    "Deposit": d.deposit,
                    "Carry Fwd Loan": d.carryFwdLoan,
                    "New Loan/Adj.": d.loanAdjustment.amount,
                    "Total Loan": d.totalLoan,
                    "Interest": d.interest,
                });
            });
            data.push({}); // Spacer row
        });
       filename = `ledger-report-${reportTitle.replace(/ /g, '_').toLowerCase()}.csv`;
    }

    if (data.length === 0) return;

    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const BalanceBox = ({ title, balanceData }: { title: string; balanceData: ReportTotals }) => (
    <div className="w-full">
        <h4 className="font-semibold mb-2 text-sm text-muted-foreground text-center">{title}</h4>
        <div className="text-xs space-y-1">
            <div className="flex justify-between">
                <span className="font-semibold text-right">Total Deposit</span>
                <span className="font-semibold">₹{balanceData.deposit.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
                <span className="font-semibold text-right">Total Interest</span>
                <span className="font-semibold">₹{balanceData.interest.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
                <span className="font-semibold text-red-500 text-right">Total Loan Given</span>
                <span className="font-semibold text-red-500">₹{balanceData.loanGiven.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
                <span className="font-semibold text-green-500 text-right">Total Loan Recovery</span>
                <span className="font-semibold text-green-500">₹{balanceData.loanRecovery.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
                <span className="font-bold text-blue-500 text-right">Closing Balance</span>
                <span className="font-bold text-blue-500">₹{balanceData.totalReceived.toLocaleString()}</span>
            </div>
        </div>
    </div>
  );

  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.3 } },
  };

  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: 0.05,
      },
    },
  };
  
  const reportTitle = useMemo(() => {
    if (!activeTerm) return "All-Time Reports";
    const start = format(new Date(activeTerm.startDate), 'MMM yyyy');
    const end = activeTerm.endDate ? format(new Date(activeTerm.endDate), 'MMM yyyy') : 'Present';
    return `Reports for: ${start} - ${end}`;
  }, [activeTerm]);

  return (
    <div className="space-y-6">
      <Card className="no-print">
        <CardHeader>
            <CardTitle className="font-headline">{reportTitle}</CardTitle>
            <CardDescription>
              {activeTerm ? `Currently showing data for the selected session.` : `Currently showing all data. Go to settings to start or select a session.`}
            </CardDescription>
        </CardHeader>
      </Card>
      <motion.div
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 no-print"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Deposits</CardTitle>
              <PiggyBank className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{allTimeReportTotals.totalDeposit.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">Session deposits</p>
            </CardContent>
          </Card>
        </motion.div>
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Loans Given</CardTitle>
              <Landmark className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{allTimeReportTotals.totalLoanGiven.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">Session loans provided</p>
            </CardContent>
          </Card>
        </motion.div>
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Outstanding Loans</CardTitle>
              <CircleDollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{allTimeReportTotals.outstandingLoan.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">Current loans not yet repaid</p>
            </CardContent>
          </Card>
        </motion.div>
         <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Interest Earned</CardTitle>
              <Percent className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{allTimeReportTotals.totalInterest.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">Session interest collected</p>
            </CardContent>
          </Card>
        </motion.div>
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Net Balance</CardTitle>
              <Scale className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">₹{allTimeReportTotals.totalReceived.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">Your net cash position for this session</p>
            </CardContent>
          </Card>
        </motion.div>
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Final Balance</CardTitle>
                    <Scale className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">₹{finalBalance.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground">Total Inflows + Repayments for this session</p>
                </CardContent>
            </Card>
        </motion.div>
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total in Cash</CardTitle>
                    <Wallet className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">₹{totalInCash.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground">Net balance held in cash for this session</p>
                </CardContent>
            </Card>
        </motion.div>
        <motion.div variants={cardVariants} whileHover={{ scale: 1.05 }}>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total in Bank</CardTitle>
                    <Banknote className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                    <div className="text-2xl font-bold">₹{totalInBank.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground">Net balance held in bank for this session</p>
                </CardContent>
            </Card>
        </motion.div>
      </motion.div>

      <Collapsible>
        <Card className="printable-card">
            <CollapsibleTrigger asChild>
              <CardHeader className="cursor-pointer no-print transition-colors hover:bg-muted/50">
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle className="font-headline">Detailed Reports</CardTitle>
                    <CardDescription>A complete overview of your finances for the selected session.</CardDescription>
                  </div>
                   <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="data-[state=open]:rotate-180 transition-transform">
                        <ChevronsUpDown className="h-5 w-5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
            </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent>
              <Separator className="mb-4 no-print" />
              <Tabs defaultValue="all-time">
                <TabsList className="grid w-full grid-cols-3 no-print">
                  <TabsTrigger value="all-time">Session Summary</TabsTrigger>
                  <TabsTrigger value="monthly">Monthly Reports</TabsTrigger>
                  <TabsTrigger value="ledger">Ledger</TabsTrigger>
                </TabsList>
                <TabsContent value="all-time">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-headline print-only">{reportTitle} - Summary</h3>
                    <div className="flex gap-2 no-print">
                        <Button variant="outline" onClick={handlePrint}>
                          <Printer className="mr-2 h-4 w-4" />
                          Download PDF
                        </Button>
                         <Button variant="outline" onClick={() => handleExportCSV('all-time')}>
                          <FileDown className="mr-2 h-4 w-4" />
                          Export as CSV
                        </Button>
                    </div>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[50px]">Sr. No.</TableHead>
                        <TableHead>Customer Name</TableHead>
                        <TableHead className="text-right">Total Deposit</TableHead>
                        <TableHead className="text-right">Total Loan Given</TableHead>
                        <TableHead className="text-right">Total Loan Repaid</TableHead>
                        <TableHead className="text-right">Outstanding Loan</TableHead>
                        <TableHead className="text-right">Total Interest</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allTimeReportData.map((data, index) => (
                        <TableRow key={data.customerName}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell className="font-medium">{data.customerName}</TableCell>
                          <TableCell className="text-right">{data.totalDeposit > 0 ? `₹${data.totalDeposit.toLocaleString()}` : "-"}</TableCell>
                          <TableCell className="text-right">{data.totalLoanGiven > 0 ? `₹${data.totalLoanGiven.toLocaleString()}` : "-"}</TableCell>
                          <TableCell className="text-right">{data.totalLoanRepaid > 0 ? `₹${data.totalLoanRepaid.toLocaleString()}` : "-"}</TableCell>
                          <TableCell className="text-right font-medium">{data.outstandingLoan > 0 ? `₹${data.outstandingLoan.toLocaleString()}` : "-"}</TableCell>
                          <TableCell className="text-right">{data.totalInterest > 0 ? `₹${data.totalInterest.toLocaleString()}` : "-"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2} className="font-bold text-right">Grand Totals</TableCell>
                        <TableCell className="text-right font-bold">₹{allTimeReportTotals.totalDeposit.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-bold">₹{allTimeReportTotals.totalLoanGiven.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-bold">₹{allTimeReportTotals.totalLoanRepaid.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-bold">₹{allTimeReportTotals.outstandingLoan.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-bold">₹{allTimeReportTotals.totalInterest.toLocaleString()}</TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                  <div className="mt-6 border-t pt-6">
                    <div className="mx-auto max-w-sm">
                        <BalanceBox title="Session Summary" balanceData={{
                            deposit: allTimeReportTotals.totalDeposit,
                            interest: allTimeReportTotals.totalInterest,
                            loanGiven: allTimeReportTotals.totalLoanGiven,
                            loanRecovery: allTimeReportTotals.totalLoanRepaid,
                            totalReceived: allTimeReportTotals.totalReceived,
                            carryFwdLoan: 0,
                            loanAdjustment: 0,
                            totalLoan: allTimeReportTotals.outstandingLoan,
                        }} />
                    </div>
                  </div>
                </TabsContent>
                <TabsContent value="monthly">
                  {allMonthlyReports.length > 0 ? (
                      <Accordion type="single" collapsible value={openAccordionItem} onValueChange={setOpenAccordionItem} className="w-full">
                          {allMonthlyReports.map((report) => (
                              <AccordionItem 
                                value={report.month} 
                                key={report.month}
                                className="monthly-report-print-item"
                              >
                                  <AccordionTrigger className="font-headline text-lg no-print">
                                    Report for {report.month}
                                  </AccordionTrigger>
                                  <AccordionContent>
                                    <div className="flex justify-between items-center mb-4">
                                      <h3 className="text-lg font-headline print-only">Report for {report.month}</h3>
                                      <div className="flex gap-2 no-print">
                                          <Button 
                                              variant="outline"
                                              size="sm"
                                              onClick={handlePrint}
                                          >
                                              <Printer className="mr-2 h-4 w-4" />
                                              Download PDF
                                          </Button>
                                           <Button 
                                              variant="outline"
                                              size="sm"
                                              onClick={() => handleExportCSV('monthly', report.month)}
                                          >
                                              <FileDown className="mr-2 h-4 w-4" />
                                              Export as CSV
                                          </Button>
                                      </div>
                                    </div>
                                      <Table>
                                          <TableHeader>
                                          <TableRow>
                                              <TableHead className="w-[50px]">Sr. No.</TableHead>
                                              <TableHead>Customer Name</TableHead>
                                              <TableHead className="text-right">Deposit</TableHead>
                                              <TableHead className="text-right">Carry Fwd Loan</TableHead>
                                              <TableHead className="text-right">New Loan/Adj.</TableHead>
                                              <TableHead className="text-right">Total Loan</TableHead>
                                              <TableHead className="text-right">Interest</TableHead>
                                          </TableRow>
                                          </TableHeader>
                                          <TableBody>
                                          {report.data.length > 0 ? (
                                              report.data.map((data, index) => (
                                              <TableRow key={data.customerName}>
                                                  <TableCell>{index + 1}</TableCell>
                                                  <TableCell className="font-medium">{data.customerName}</TableCell>
                                                  <TableCell className="text-right">
                                                  {data.deposit > 0 ? `₹${data.deposit.toLocaleString()}` : "-"}
                                                  </TableCell>
                                                  <TableCell className="text-right">
                                                  {data.carryFwdLoan > 0 ? `₹${data.carryFwdLoan.toLocaleString()}` : "-"}
                                                  </TableCell>
                                                  <TableCell className="text-right">
                                                  {renderAdjustment(data.loanAdjustment)}
                                                  </TableCell>
                                                  <TableCell className="text-right font-medium">
                                                  {data.totalLoan > 0 ? `₹${data.totalLoan.toLocaleString()}` : "-"}
                                                  </TableCell>
                                                  <TableCell className="text-right">
                                                  {data.interest > 0 ? `₹${data.interest.toLocaleString()}` : "-"}
                                                  </TableCell>
                                              </TableRow>
                                              ))
                                          ) : (
                                              <TableRow>
                                              <TableCell colSpan={7} className="text-center text-muted-foreground">
                                                  No transaction data found for this month.
                                              </TableCell>
                                              </TableRow>
                                          )}
                                          </TableBody>
                                          {report.data.length > 0 && <TableFooter>
                                              <TableRow>
                                                  <TableCell colSpan={2} className="font-bold text-right">Column Totals</TableCell>
                                                  <TableCell className="text-right font-bold">₹{report.totals.deposit.toLocaleString()}</TableCell>
                                                  <TableCell className="text-right font-bold">₹{report.totals.carryFwdLoan.toLocaleString()}</TableCell>
                                                  <TableCell className="text-right font-bold">₹{report.totals.loanAdjustment.toLocaleString()}</TableCell>
                                                  <TableCell className="text-right font-bold">₹{report.totals.totalLoan.toLocaleString()}</TableCell>
                                                  <TableCell className="text-right font-bold">₹{report.totals.interest.toLocaleString()}</TableCell>
                                              </TableRow>
                                              <TableRow>
                                                <TableCell colSpan={7} className="p-2">
                                                  <div className="flex gap-4">
                                                    <BalanceBox title="Previous Month Balance" balanceData={report.previousMonthBalance} />
                                                    <BalanceBox title={`BALANCE FOR ${report.month.split(' ')[0].toUpperCase()}`} balanceData={report.totals} />
                                                     <BalanceBox title="Total Closing Balance" balanceData={report.runningTotalBalance} />
                                                  </div>
                                                </TableCell>
                                              </TableRow>
                                          </TableFooter>}
                                      </Table>
                                  </AccordionContent>
                              </AccordionItem>
                          ))}
                      </Accordion>
                  ) : (
                      <p className="text-muted-foreground text-center py-8">No monthly transaction data found for this session.</p>
                  )}
                </TabsContent>
                <TabsContent value="ledger">
                    <div className="flex justify-between items-center mb-4 no-print">
                      <h3 className="text-lg font-headline">Consolidated Ledger</h3>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={handlePrint}>
                          <Printer className="mr-2 h-4 w-4" />
                          Download PDF
                        </Button>
                         <Button variant="outline" onClick={() => handleExportCSV('ledger')}>
                          <FileDown className="mr-2 h-4 w-4" />
                          Export as CSV
                        </Button>
                      </div>
                    </div>
                    {allMonthlyReports.length > 0 ? (
                      <div className="space-y-8">
                        {allMonthlyReports.map((report) => (
                          <div key={report.month} className="border-t pt-6 monthly-report-print-item">
                            <h4 className="text-xl font-semibold mb-4 text-center font-headline">{`Ledger for ${report.month}`}</h4>
                            
                            <div className="mb-4 p-2 border rounded-md bg-muted/50 text-center">
                                <span className="font-semibold text-sm text-muted-foreground">Opening Balance: </span> 
                                <span className="font-bold text-sm text-blue-500">₹{report.previousMonthBalance.totalReceived.toLocaleString()}</span>
                                <span className="mx-2 text-sm text-muted-foreground">|</span>
                                <span className="font-semibold text-sm text-muted-foreground">Total Deposit: </span> 
                                <span className="font-bold text-sm">₹{report.previousMonthBalance.deposit.toLocaleString()}</span>
                                <span className="mx-2 text-sm text-muted-foreground">|</span>
                                <span className="font-semibold text-sm text-muted-foreground">Total Debit: </span> 
                                <span className="font-bold text-sm text-red-500">₹{report.previousMonthBalance.totalLoan.toLocaleString()}</span>
                            </div>

                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="w-[50px]">Sr. No.</TableHead>
                                  <TableHead>Customer Name</TableHead>
                                  <TableHead className="text-right">Deposit</TableHead>
                                  <TableHead className="text-right">Carry Fwd Loan</TableHead>
                                  <TableHead className="text-right">New Loan/Adj.</TableHead>
                                  <TableHead className="text-right">Total Loan</TableHead>
                                  <TableHead className="text-right">Interest</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {report.data.length > 0 ? (
                                  report.data.map((data, index) => (
                                    <TableRow key={data.customerName}>
                                      <TableCell>{index + 1}</TableCell>
                                      <TableCell className="font-medium">{data.customerName}</TableCell>
                                      <TableCell className="text-right">{data.deposit > 0 ? `₹${data.deposit.toLocaleString()}` : "-"}</TableCell>
                                      <TableCell className="text-right">{data.carryFwdLoan > 0 ? `₹${data.carryFwdLoan.toLocaleString()}` : "-"}</TableCell>
                                      <TableCell className="text-right">{renderAdjustment(data.loanAdjustment)}</TableCell>
                                      <TableCell className="text-right font-medium">{data.totalLoan > 0 ? `₹${data.totalLoan.toLocaleString()}` : "-"}</TableCell>
                                      <TableCell className="text-right">{data.interest > 0 ? `₹${data.interest.toLocaleString()}` : "-"}</TableCell>
                                    </TableRow>
                                  ))
                                ) : (
                                  <TableRow>
                                    <TableCell colSpan={7} className="text-center text-muted-foreground">No transactions this month.</TableCell>
                                  </TableRow>
                                )}
                              </TableBody>
                               {report.data.length > 0 && <TableFooter>
                                <TableRow>
                                  <TableCell colSpan={2} className="font-bold text-right">Month Totals</TableCell>
                                  <TableCell className="text-right font-bold">₹{report.totals.deposit.toLocaleString()}</TableCell>
                                  <TableCell className="text-right font-bold">₹{report.totals.carryFwdLoan.toLocaleString()}</TableCell>
                                  <TableCell className="text-right font-bold">₹{report.totals.loanAdjustment.toLocaleString()}</TableCell>
                                  <TableCell className="text-right font-bold">₹{report.totals.totalLoan.toLocaleString()}</TableCell>
                                  <TableCell className="text-right font-bold">₹{report.totals.interest.toLocaleString()}</TableCell>
                                </TableRow>
                              </TableFooter>}
                            </Table>

                            <div className="mt-4 p-2 border rounded-md bg-muted/50 text-center">
                                <span className="font-semibold text-sm text-muted-foreground">Closing Balance: </span>
                                <span className="font-bold text-sm text-blue-500">₹{report.runningTotalBalance.totalReceived.toLocaleString()}</span>
                                <span className="mx-2 text-sm text-muted-foreground">|</span>
                                <span className="font-semibold text-sm text-muted-foreground">Total Deposit: </span>
                                <span className="font-bold text-sm">₹{report.runningTotalBalance.deposit.toLocaleString()}</span>
                                <span className="mx-2 text-sm text-muted-foreground">|</span>
                                <span className="font-semibold text-sm text-muted-foreground">Total Debit: </span>
                                <span className="font-bold text-sm text-red-500">₹{report.runningTotalBalance.totalLoan.toLocaleString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted-foreground text-center py-8">No ledger data found for this session.</p>
                    )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  );
}
