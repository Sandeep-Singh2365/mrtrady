import { getPaddleEnvironment } from "@/lib/paddle";

export function PaymentTestModeBanner() {
  if (getPaddleEnvironment() !== "sandbox") return null;
  return (
    <div className="w-full border-b border-accent bg-accent px-4 py-2 text-center text-sm text-accent-foreground">
      All payments made in the preview are in test mode.{" "}
      <a href="https://developer.paddle.com/concepts/sell/sandbox" target="_blank" rel="noopener noreferrer" className="font-medium underline">Read more</a>
    </div>
  );
}
