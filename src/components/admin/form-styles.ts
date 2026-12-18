// Plain constants for admin forms. Not in a "use client" file: a server page that imports a value
// from one gets a client reference, not the string, and `${inputClass} …` then breaks the classes.
export const inputClass = "h-10 w-full rounded-xl border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
