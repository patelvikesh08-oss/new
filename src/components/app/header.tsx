
"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Settings, User, LogOut, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { Navigation } from "@/components/app/navigation";
import { useAuth } from "@/hooks/use-auth";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const getTitleFromPathname = (pathname: string): string => {
  if (pathname.includes("/dashboard")) return "Dashboard";
  if (pathname.includes("/reports")) return "Reports";
  if (pathname.includes("/customers")) return "Manage Customers";
  if (pathname.includes("/monthly-entry/deposit")) return "Deposit Entry";
  if (pathname.includes("/monthly-entry/loan")) return "Loan Entry";
  if (pathname.includes("/monthly-entry/interest")) return "Interest Tracking";
  if (pathname.includes("/settings")) return "Settings";
  if (pathname.includes("/select-session")) return "Select Session";
  return "MiniBank";
};

export function AppHeader({ className }: { className?: string }) {
  const pathname = usePathname();
  const { user, signOut, impersonatingUser, stopImpersonating } = useAuth();
  const title = useMemo(() => getTitleFromPathname(pathname), [pathname]);

  return (
    <>
    {impersonatingUser && (
      <div className="w-full bg-yellow-400 text-yellow-900 text-center py-2 px-4 flex justify-center items-center gap-4 no-print">
        <AlertTriangle className="h-5 w-5" />
        <p className="text-sm font-semibold">
          You are currently impersonating {impersonatingUser.name}.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="bg-yellow-50 text-yellow-900 hover:bg-yellow-100"
          onClick={stopImpersonating}
        >
          <LogOut className="mr-2 h-4 w-4" />
          Return to Admin View
        </Button>
      </div>
    )}
    <header className={cn("sticky top-0 z-30 flex h-14 items-center gap-4 border-b bg-background px-4 sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6", className)}>
        <Navigation />
        <div className="flex-1">
            <h1 className="font-semibold text-lg">{title}</h1>
        </div>
        {user?.role === "admin" && !impersonatingUser && (
            <Link href="/settings">
                <Button variant="ghost" size="icon">
                    <Settings className="h-5 w-5" />
                    <span className="sr-only">Settings</span>
                </Button>
            </Link>
        )}
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                    <User className="h-5 w-5" />
                    <span className="sr-only">User Menu</span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <Link href="/dashboard">Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem disabled>
                    <span className="capitalize">{user?.role}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={signOut}>Sign Out</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    </header>
  </>
  );
}
