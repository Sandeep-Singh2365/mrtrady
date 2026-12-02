/** Small Mr Trady credit on every customer-facing page (like ServiceM8's footer). */
export function PoweredBy() {
  return (
    <p className="no-print py-6 text-center text-xs text-muted-foreground">
      Sent with <a href="/" className="font-semibold text-foreground hover:underline">Mr Trady</a> — job management for trades
    </p>
  );
}
