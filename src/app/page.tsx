
"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { AnimatePresence, motion } from "framer-motion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";


function LoginForm({ role }: { role: 'admin' | 'user' }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await signIn(email, password);
      // Successful sign-in is handled by the main layout's redirect
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Sign In Failed",
        description: "Please check your email and password.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={`${role}-email`}>Email</Label>
        <Input
          id={`${role}-email`}
          type="email"
          placeholder={role === 'admin' ? "admin@example.com" : "user@example.com"}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${role}-password`}>Password</Label>
        <Input
          id={`${role}-password`}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Signing In..." : "Sign In"}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.push("/dashboard");
    }
  }, [user, loading, router]);
  
  if (loading || (!loading && user)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Tabs defaultValue="admin" className="w-full max-w-sm">
             <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="admin">Admin Sign In</TabsTrigger>
              <TabsTrigger value="user">User Sign In</TabsTrigger>
            </TabsList>
            <TabsContent value="admin">
                <Card>
                    <CardHeader>
                    <CardTitle className="font-headline text-2xl">
                        Admin Login
                    </CardTitle>
                    <CardDescription>
                        Enter your administrator credentials to access the dashboard.
                    </CardDescription>
                    </CardHeader>
                    <CardContent>
                    <LoginForm role="admin" />
                    </CardContent>
                </Card>
            </TabsContent>
            <TabsContent value="user">
               <Card>
                    <CardHeader>
                    <CardTitle className="font-headline text-2xl">
                        User Login
                    </CardTitle>
                    <CardDescription>
                       Enter your credentials to view your financial summary.
                    </CardDescription>
                    </CardHeader>
                    <CardContent>
                    <LoginForm role="user" />
                    </CardContent>
                </Card>
            </TabsContent>
          </Tabs>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
