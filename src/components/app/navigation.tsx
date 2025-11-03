"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight } from "lucide-react";

export function Navigation() {
  const router = useRouter();

  return (
    <div className="flex gap-2">
      <Button variant="ghost" size="icon" onClick={() => router.back()}>
        <ArrowLeft className="h-5 w-5" />
        <span className="sr-only">Back</span>
      </Button>
      <Button variant="ghost" size="icon" onClick={() => router.forward()}>
        <ArrowRight className="h-5 w-5" />
        <span className="sr-only">Forward</span>
      </Button>
    </div>
  );
}
