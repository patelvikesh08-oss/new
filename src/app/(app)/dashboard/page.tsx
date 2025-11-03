"use client";

import React, { useMemo } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  LayoutDashboard,
  Users,
  PiggyBank,
  Landmark,
  ArrowRight,
  Percent,
  Wallet, 
  Banknote
} from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useTransactionStore } from "@/store/transaction-store";
import { format, parseISO, startOfMonth } from "date-fns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const allNavItems = [
  {
    href: "/customers",
    label: "User Management",
    description: "Give access to customers with a unique ID.",
    icon: Users,
    adminOnly: true,
  },
  {
    href: "/monthly-entry/deposit",
    label: "Deposit Entry",
    description: "Record monthly deposit transactions.",
    icon: PiggyBank,
    adminOnly: false,
  },
  {
    href: "/monthly-entry/loan",
    label: "Loan Entry",
    description: "Manage monthly loan and interest data.",
    icon: Landmark,
    adminOnly: false,
  },
  {
    href: "/monthly-entry/interest",
    label: "Interest Tracking",
    description: "View all-time interest summaries.",
    icon: Percent,
    adminOnly: false,
  },
  {
    href: "/reports",
    label: "Summary and reports",
    description: "View and generate financial reports.",
    icon: LayoutDashboard,
    adminOnly: false,
  },
];

function AdminDashboard() {
  const { user } = useAuth();
  
  const navItems = allNavItems.filter(item => !item.adminOnly || user?.role === 'admin');

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: {
        duration: 0.3,
        ease: "easeOut",
      },
    },
  };
  
   return (
    <div className="space-y-6">
      <motion.div
        className="text-center"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className="text-3xl font-bold font-headline">Welcome to MiniBank</h1>
        <p className="text-muted-foreground mt-2">
          Your central hub for managing finances.
        </p>
      </motion.div>

      <motion.div
        className="grid gap-6 md:grid-cols-2 lg:grid-cols-2"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {navItems.map((item) => (
          <motion.div key={item.href} variants={itemVariants}>
            <Link href={item.href} className="block group">
              <Card className="h-full transition-all duration-300 ease-in-out group-hover:shadow-lg group-hover:border-primary/50 group-hover:-translate-y-1">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <item.icon className="h-8 w-8 text-primary" />
                      <div>
                        <CardTitle className="font-headline text-xl">
                          {item.label}
                        </CardTitle>
                        <CardDescription>{item.description}</CardDescription>
                      </div>
                    </div>
                    <ArrowRight className="h-5 w-5 text-muted-foreground transition-transform group-hover:translate-x-1" />
                  </div>
                </CardHeader>
              </Card>
            </Link>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
}


function UserDashboard() {
  const { user } = useAuth();
  const { transactions } = useTransactionStore();

  const { monthlyData, totals } = useMemo(() => {
    if (!user) {
      return { monthlyData: [], totals: {} };
    }

    const userTransactions = transactions.filter(t => t.customerName === user.name);

    const groupedByMonth = userTransactions.reduce((acc, tx) => {
      const monthKey = format(startOfMonth(parseISO(tx.date)), "yyyy-MM");
      if (!acc[monthKey]) {
        acc[monthKey] = [];
      }
      acc[monthKey].push(tx);
      return acc;
    }, {} as Record<string, typeof userTransactions>);
    
    const sortedMonths = Object.keys(groupedByMonth).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    const data = sortedMonths.map(monthKey => ({
      month: format(parseISO(monthKey), "MMMM yyyy"),
      transactions: groupedByMonth[monthKey].sort((a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime()),
    }));

     const calculatedTotals = userTransactions.reduce((acc, t) => {
        if (t.type === 'Deposit') acc.deposit += t.amount;
        if (t.type === 'Loan') acc.loan += t.amount;
        if (t.type === 'Interest') acc.interest += t.amount;
        if (t.type === 'Loan Repayment') acc.repayment += t.amount;
        return acc;
    }, { deposit: 0, loan: 0, interest: 0, repayment: 0 });

    return { monthlyData: data, totals: calculatedTotals };
  }, [user, transactions]);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1 },
  };
  
  const outstandingLoan = (totals.loan || 0) - (totals.repayment || 0);

  if (!user) {
    return null;
  }
  
  return (
     <motion.div 
        className="space-y-6"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
    >
        <motion.div variants={itemVariants}>
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline text-3xl">Welcome, {user.name}!</CardTitle>
                    <CardDescription>Here is your financial summary.</CardDescription>
                </CardHeader>
            </Card>
        </motion.div>
        
        <motion.div
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
            variants={containerVariants}
        >
            <motion.div variants={itemVariants}>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Deposits</CardTitle>
                        <PiggyBank className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">₹{(totals.deposit || 0).toLocaleString()}</div>
                    </CardContent>
                </Card>
            </motion.div>
            <motion.div variants={itemVariants}>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Loan Taken</CardTitle>
                        <Landmark className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">₹{(totals.loan || 0).toLocaleString()}</div>
                    </CardContent>
                </Card>
            </motion.div>
             <motion.div variants={itemVariants}>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Repaid</CardTitle>
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">₹{(totals.repayment || 0).toLocaleString()}</div>
                    </CardContent>
                </Card>
            </motion.div>
            <motion.div variants={itemVariants}>
                <Card className={outstandingLoan > 0 ? "bg-destructive/10 border-destructive/20" : "bg-green-500/10 border-green-500/20"}>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Outstanding Loan</CardTitle>
                        <Wallet className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">₹{outstandingLoan.toLocaleString()}</div>
                    </CardContent>
                </Card>
            </motion.div>
        </motion.div>

        {monthlyData.length > 0 ? monthlyData.map(data => (
            <motion.div variants={itemVariants} key={data.month}>
                <Card>
                    <CardHeader>
                        <CardTitle className="font-headline">{data.month}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead className="text-right">Amount</TableHead>
                                    <TableHead>Method</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data.transactions.map(tx => (
                                    <TableRow key={tx.id}>
                                        <TableCell>{format(parseISO(tx.date), "do MMM, yyyy")}</TableCell>
                                        <TableCell>
                                            <Badge variant={
                                                tx.type === 'Deposit' || tx.type === 'Loan Repayment' ? 'default' :
                                                tx.type === 'Loan' ? 'destructive' :
                                                'secondary'
                                            }>{tx.type}</Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-medium">₹{tx.amount.toLocaleString()}</TableCell>
                                         <TableCell>
                                            {(tx.cashAmount || 0) > 0 && (tx.bankAmount || 0) > 0 ? 'Split' : (tx.cashAmount || 0) > 0 ? 'Cash' : 'Bank'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </motion.div>
        )) : (
             <motion.div variants={itemVariants}>
                <Card>
                    <CardContent className="pt-6">
                        <p className="text-center text-muted-foreground">You have no transactions yet.</p>
                    </CardContent>
                </Card>
             </motion.div>
        )}
    </motion.div>
  )
}

export default function DashboardPage() {
  const { user } = useAuth();
  
  if (!user) {
    return null; // or a loading indicator
  }

  return user.role === 'admin' ? <AdminDashboard /> : <UserDashboard />;
}
