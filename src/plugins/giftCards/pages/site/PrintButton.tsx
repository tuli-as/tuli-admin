"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()} className="rounded-full">
      <Printer className="h-4 w-4" /> Skriv ut
    </Button>
  );
}
