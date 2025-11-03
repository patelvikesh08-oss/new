
"use client";

import React, { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useSettingsStore } from "@/store/settings-store";
import { useTransactionStore } from "@/store/transaction-store";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { toast } from "@/hooks/use-toast";
import { Percent, User, Palette, DatabaseZap, AlertTriangle, Download, Calendar as CalendarIcon, Check, X, Trash2, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { Label } from "@/components/ui/label";
import { useTermStoreContext } from "@/store/term-store.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import { collection, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { type Customer } from "@/lib/data";


const settingsSchema = z.object({
  interestRate: z
    .number({
      required_error: "Interest rate is required.",
      invalid_type_error: "Interest rate must be a number.",
    })
    .min(0, "Interest rate cannot be negative.")
    .max(100, "Interest rate cannot be more than 100%.")
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

function FinancialTermManagement() {
  const { terms, activeTerm, startNewTerm, endCurrentTerm, setActiveTerm, deleteTerm, revertLastFinalizedTerm } = useTermStoreContext();
  const { removeTransactionsByTermId } = useTransactionStore();
  const [newTermStartDate, setNewTermStartDate] = useState<Date | undefined>();
  const [isStartingNew, setIsStartingNew] = useState(false);

  const handleStartNewTerm = () => {
    if (newTermStartDate) {
      startNewTerm(newTermStartDate);
      setNewTermStartDate(undefined);
      setIsStartingNew(false);
      toast({ title: "New session started!" });
    }
  };

  const handleEndCurrentTerm = () => {
    endCurrentTerm();
    toast({ title: "Session Finalized", description: "The current session has been locked." });
  };

  const handleDeleteTerm = (termId: string) => {
    deleteTerm(termId);
    removeTransactionsByTermId(termId);
    toast({ title: "Session Deleted", description: "The session and all its transactions have been removed." });
  };
  
  const handleRevert = () => {
    revertLastFinalizedTerm();
    toast({ title: "Session Reverted", description: "The last finalized session is now active again." });
  }

  const hasUnfinalizedTerm = terms.some(t => !t.isFinalized);
  const lastFinalizedTerm = terms.filter(t => t.isFinalized).sort((a, b) => new Date(b.endDate!).getTime() - new Date(a.endDate!).getTime())[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-headline">Session Management</CardTitle>
        <CardDescription>Manage your fund collection and distribution sessions.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {activeTerm && !activeTerm.isFinalized ? (
          <div className="p-4 border rounded-lg bg-green-50 dark:bg-green-900/20">
            <h4 className="font-semibold text-green-800 dark:text-green-300">Active Session</h4>
            <p className="text-sm text-green-700 dark:text-green-400">
              Started on: {format(new Date(activeTerm.startDate), 'PPP')}
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" className="mt-4">End Session & Distribute</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will finalize and lock the current session. No more transactions can be added. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleEndCurrentTerm}>Yes, End Session</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ) : (
          <div className="p-4 border rounded-lg">
             <h4 className="font-semibold">No Active Session</h4>
             <p className="text-sm text-muted-foreground">Start a new session to begin collecting funds.</p>
             {!isStartingNew && (
                <Button className="mt-4" onClick={() => setIsStartingNew(true)} disabled={hasUnfinalizedTerm}>
                  Start New Session
                </Button>
             )}
             {hasUnfinalizedTerm && !activeTerm && <p className="text-xs text-destructive mt-2">You must end the current session before starting a new one.</p>}
          </div>
        )}
        
        {lastFinalizedTerm && !hasUnfinalizedTerm && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm">
                <RotateCcw className="mr-2 h-4 w-4" /> Revert Last Finalization
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Revert Finalized Session?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will reopen the session that ended on {format(new Date(lastFinalizedTerm.endDate!), 'PPP')}. You will be able to add or edit transactions in it again. Are you sure?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleRevert}>Yes, Revert</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}

        {isStartingNew && (
          <div className="p-4 border rounded-lg space-y-4">
            <h4 className="font-semibold">New Session Details</h4>
            <div>
              <Label>Session Start Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={"outline"}
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !newTermStartDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {newTermStartDate ? format(newTermStartDate, "PPP") : <span>Pick a date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={newTermStartDate}
                    onSelect={setNewTermStartDate}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" onClick={() => setIsStartingNew(false)}>Cancel</Button>
              <Button onClick={handleStartNewTerm} disabled={!newTermStartDate}>Confirm & Start</Button>
            </div>
          </div>
        )}

        {terms.length > 0 && (
          <div>
            <h4 className="font-medium mb-2">Session History</h4>
            <div className="space-y-2">
              {terms.map(term => (
                <div key={term.id} className="flex justify-between items-center p-2 border rounded-md">
                   <div className="flex items-center gap-4">
                     <Button
                        size="sm"
                        variant={activeTerm?.id === term.id ? "secondary" : "ghost"}
                        onClick={() => setActiveTerm(term.id)}
                        className="flex-grow text-left"
                      >
                       {activeTerm?.id === term.id && <Check className="mr-2 h-4 w-4"/>}
                        <div>
                           <p className="font-medium">
                            {`Session started ${format(new Date(term.startDate), 'PPP')}`}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {term.isFinalized
                              ? `Ended: ${format(new Date(term.endDate!), 'PPP')}`
                              : "Status: Active"}
                          </p>
                        </div>
                      </Button>
                   </div>
                   <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          disabled={activeTerm?.id === term.id}
                          title={activeTerm?.id === term.id ? "Cannot delete the active session." : "Delete session"}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently delete this session and all of its associated transactions. This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteTerm(term.id)}
                            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                          >
                            Yes, Delete Session
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                </div>
              ))}
            </div>
          </div>
        )}

      </CardContent>
    </Card>
  );
}


export default function SettingsPage() {
  const { interestRate, setInterestRate } = useSettingsStore();
  const { resetAllTransactions } = useTransactionStore();
  const { deleteAllTerms } = useTermStoreContext();
  const { user } = useAuth();
  const router = useRouter();
  const firestore = useFirestore();

  const customersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, "customers");
  }, [firestore]);
  const { data: customers } = useCollection<Customer>(customersQuery);

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      interestRate: interestRate,
    },
    mode: "onChange",
  });
  
  React.useEffect(() => {
    form.reset({ interestRate });
  }, [interestRate, form]);

  const onSubmit = (data: SettingsFormValues) => {
    setInterestRate(data.interestRate);
    toast({
      title: "Settings Saved",
      description: "Your new settings have been applied.",
    });
  };

  const handleDeleteAllData = async () => {
    if (!firestore) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not connect to the database.",
      });
      return;
    }
    
    // Reset all transactions in local state
    resetAllTransactions();
    
    // Reset all terms in local state
    deleteAllTerms();

    // Delete all customers from Firestore
    if (customers && customers.length > 0) {
      try {
        const batch = writeBatch(firestore);
        customers.forEach(customer => {
          const docRef = doc(firestore, "customers", customer.id);
          batch.delete(docRef);
        });
        await batch.commit();

      } catch (error) {
         toast({
          variant: "destructive",
          title: "Customer Deletion Failed",
          description: "Could not delete all customers from the database.",
        });
        // We still show the success toast because transactions and sessions were cleared
      }
    }

    toast({
      title: "All Data Deleted",
      description: "All customer, transaction, and session data has been cleared.",
    });
  };

  const handleDownloadData = () => {
    router.push('/reports');
    toast({
      title: "Redirecting to Reports",
      description: "Use the 'Download PDF' button on the reports page to get your backup.",
    });
  };
  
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
    <motion.div 
      className="space-y-8"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {user?.role === 'admin' && (
        <>
          <motion.div variants={itemVariants}>
            <FinancialTermManagement />
          </motion.div>
          <motion.div variants={itemVariants}>
            <Card>
              <CardHeader>
                <div className="flex items-start gap-4">
                  <div className="bg-primary/10 p-3 rounded-full">
                    <Percent className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="font-headline">Financial Settings</CardTitle>
                    <CardDescription>
                      Manage application-wide financial settings.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <FormField
                      control={form.control}
                      name="interestRate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Default Loan Interest Rate (%)</FormLabel>
                          <FormControl>
                            <div className="relative">
                                <Input
                                  type="number"
                                  step="0.1"
                                  placeholder="e.g., 2"
                                  {...field}
                                  onChange={e => field.onChange(parseFloat(e.target.value))}
                                  className="pl-8"
                                />
                                <Percent className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            </div>
                          </FormControl>
                          <FormDescription>
                            This rate is automatically applied to carry-forward loans each month.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex justify-end">
                      <Button type="submit">Save Changes</Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </motion.div>
        </>
      )}
      
      {user?.role === 'admin' && (
        <motion.div variants={itemVariants}>
          <Card>
            <CardHeader>
               <div className="flex items-start gap-4">
                  <div className="bg-destructive/10 p-3 rounded-full">
                      <DatabaseZap className="h-6 w-6 text-destructive" />
                  </div>
                  <div>
                      <CardTitle className="font-headline">Data Management</CardTitle>
                      <CardDescription>
                        Handle application data, including permanent deletion.
                      </CardDescription>
                  </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0" />
                  <div className="flex-1">
                    <h4 className="font-semibold text-destructive">Danger Zone</h4>
                    <p className="text-sm text-destructive/80 mt-1">
                      Resetting your data is an irreversible action. All customer transactions, including deposits, loans, and interest records, will be permanently deleted.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button variant="outline" onClick={handleDownloadData}>
                        <Download className="mr-2 h-4 w-4" />
                        Download All Data (as PDF)
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="destructive">DELETE ALL DETAIL INCLUDING CUSTOMER LIST</Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will permanently delete ALL customer profiles, ALL transaction data, and ALL session history from the application. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDeleteAllData} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">Yes, Delete Everything</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      <motion.div variants={itemVariants}>
        <Card className="opacity-50 pointer-events-none">
          <CardHeader>
             <div className="flex items-start gap-4">
                <div className="bg-accent/20 p-3 rounded-full">
                    <User className="h-6 w-6 text-accent" />
                </div>
                <div>
                    <CardTitle className="font-headline">User Profile</CardTitle>
                    <CardDescription>
                      This section is under construction.
                    </CardDescription>
                </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
             <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" placeholder="Your Name" disabled />
            </div>
             <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" placeholder="your@email.com" disabled />
            </div>
             <Button disabled>Update Profile</Button>
          </CardContent>
        </Card>
      </motion.div>
      
      <motion.div variants={itemVariants}>
        <Card className="opacity-50 pointer-events-none">
          <CardHeader>
             <div className="flex items-start gap-4">
                <div className="bg-secondary p-3 rounded-full">
                    <Palette className="h-6 w-6 text-secondary-foreground" />
                </div>
                <div>
                    <CardTitle className="font-headline">Appearance</CardTitle>
                    <CardDescription>
                      This section is under construction.
                    </CardDescription>
                </div>
            </div>
          </CardHeader>
          <CardContent>
            <Label>Theme</Label>
            <p className="text-sm text-muted-foreground">Choose your preferred theme.</p>
             <div className="flex items-center space-x-2 mt-2">
                <Button variant="outline" disabled>Light</Button>
                <Button variant="outline" disabled>Dark</Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>

    </motion.div>
  );
}
