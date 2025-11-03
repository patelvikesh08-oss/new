"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTermStoreContext } from "@/store/term-store.tsx";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CalendarCheck, CalendarX } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import React from "react";

export default function SelectSessionPage() {
  const { user } = useAuth();
  const { terms, setActiveTerm } = useTermStoreContext();
  const router = useRouter();

  const handleSelectTerm = (termId: string) => {
    setActiveTerm(termId);
    router.push("/dashboard");
  };

  React.useEffect(() => {
    // If a non-admin user lands here, redirect them
    if (user && user.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [user, router]);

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
    },
  };
  
  const sortedTerms = [...terms].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());

  return (
    <div className="flex min-h-full items-center justify-center">
      <motion.div
        initial="hidden"
        animate="visible"
        variants={containerVariants}
        className="w-full max-w-2xl"
      >
        <Card>
          <CardHeader>
            <CardTitle className="font-headline text-2xl">Select a Financial Session</CardTitle>
            <CardDescription>
              Choose the session you want to work with. Your data will be scoped to this session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sortedTerms.length === 0 ? (
              <motion.div variants={itemVariants} className="text-center text-muted-foreground p-8">
                <p>No financial sessions found.</p>
                <Button className="mt-4" onClick={() => router.push('/settings')}>
                  Go to Settings to Start a New Session
                </Button>
              </motion.div>
            ) : (
              sortedTerms.map((term) => (
                <motion.div key={term.id} variants={itemVariants}>
                  <Button
                    variant="outline"
                    className="w-full h-auto justify-start p-4 text-left"
                    onClick={() => handleSelectTerm(term.id)}
                  >
                    <div className="flex items-center gap-4 w-full">
                      {term.isFinalized ? (
                         <CalendarX className="h-6 w-6 text-destructive flex-shrink-0" />
                      ) : (
                         <CalendarCheck className="h-6 w-6 text-primary flex-shrink-0" />
                      )}
                      <div className="flex-grow">
                          <p className="font-semibold">
                            Session starting {format(new Date(term.startDate), 'do MMMM, yyyy')}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {term.isFinalized
                              ? `Ended: ${format(new Date(term.endDate!), 'do MMMM, yyyy')}`
                              : "Status: Active"}
                          </p>
                      </div>
                       <div className="flex-shrink-0">
                          {term.isFinalized ? (
                             <span className="text-xs font-semibold text-destructive py-1 px-2 rounded-full bg-destructive/10">Finalized</span>
                          ) : (
                             <span className="text-xs font-semibold text-primary py-1 px-2 rounded-full bg-primary/10">Active</span>
                          )}
                      </div>
                    </div>
                  </Button>
                </motion.div>
              ))
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
