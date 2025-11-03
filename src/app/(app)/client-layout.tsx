"use client";
import React from "react";
import { Button } from "@/components/ui/button";
import { Settings, User } from "lucide-react";
import { AppHeader } from "@/components/app/header";
import { useAuth } from "@/hooks/use-auth";
import { useRouter, usePathname, redirect } from "next/navigation";
import { useTermStoreContext } from "@/store/term-store.tsx";
import { cn } from "@/lib/utils";

export function AppClientLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { terms, activeTermId } = useTermStoreContext();

  React.useEffect(() => {
    if (loading) return; // Wait until loading is false

    if (!user) {
      redirect("/");
      return;
    }
    
    // This logic should only run for authenticated 'admin' users
    if (user.role === 'admin' && !activeTermId && terms.length > 0 && pathname !== '/select-session') {
       router.push('/select-session');
    }
  }, [user, loading, router, activeTermId, terms, pathname]);
  
  const showNavElements = pathname !== '/select-session';

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p>Loading...</p>
      </div>
    );
  }
  
   if (user?.role === 'admin' && !activeTermId && terms.length > 0 && pathname !== '/select-session') {
    return (
       <div className="flex min-h-screen items-center justify-center">
         {children}
       </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
       {showNavElements && (
        <AppHeader />
      )}
      <main className={cn("flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6", !showNavElements && "p-0")}>
        {children}
      </main>
    </div>
  );
}
