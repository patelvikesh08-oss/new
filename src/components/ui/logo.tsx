import { cn } from "@/lib/utils";
import { Wallet } from "lucide-react";

export function Logo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex h-14 items-center gap-2 px-4 group-data-[collapsible=icon]:justify-center lg:h-[60px] lg:px-6",
        className
      )}
    >
      <Wallet className="h-6 w-6 text-primary" />
      <span className="font-headline text-lg font-semibold text-foreground group-data-[collapsible=icon]:hidden">
        MiniBank
      </span>
    </div>
  );
}
