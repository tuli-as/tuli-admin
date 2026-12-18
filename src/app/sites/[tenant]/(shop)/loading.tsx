// Shown while a page that needs the server (account, club …) loads, so a click always
// gives feedback. Pages that are built ahead of time open straight away and skip this.
export default function Loading() {
  return (
    // Full screen height, so the footer does not jump up and down while the page loads
    <div className="flex min-h-[100svh] items-center justify-center" aria-busy="true" aria-label="Laster">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  );
}
