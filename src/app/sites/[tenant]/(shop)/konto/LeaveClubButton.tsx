"use client";

import { leaveClubAction } from "./actions";

export default function LeaveClubButton() {
  return (
    <form
      action={leaveClubAction}
      onSubmit={(e) => {
        if (!confirm("Melde deg ut av kundeklubben? Du mister medlemsfordelene og får ikke lenger tilbud på e-post.")) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" className="text-sm text-foreground/60 underline underline-offset-4 hover:text-foreground">
        Meld meg ut av kundeklubben
      </button>
    </form>
  );
}
