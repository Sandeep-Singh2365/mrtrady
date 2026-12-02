import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Star } from "lucide-react";
import { toast } from "@/lib/toast";
import { getFeedbackJob, submitFeedback } from "@/lib/public.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/feedback/$token")({
  head: () => ({
    meta: [
      { title: "How did we do? — Mr Trady" },
      { name: "description", content: "Rate the work we did for you." },
      { property: "og:title", content: "How did we do? — Mr Trady" },
      { property: "og:description", content: "Rate the work we did for you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Feedback,
});

function Feedback() {
  const { token } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: [keys.fb, token], queryFn: () => getFeedbackJob({ data: { token } }) });
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  if (isLoading) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  if (!data) return <div className="p-10 text-center">This link is not valid.</div>;
  async function send() {
    if (!rating) { toast.error("Pick a star rating"); return; }
    await submitFeedback({ data: { token, rating, comment } });
    setSent(true);
  }
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <div className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 text-center">
        <div className="text-sm text-muted-foreground">{data.business?.name}</div>
        <h1 className="text-2xl font-bold">How did we do?</h1>
        <p className="text-sm text-muted-foreground">Job #{data.job_no} — {data.title}</p>
        {sent || data.done ? (
          <p className="font-medium">Thanks for your feedback!</p>
        ) : (
          <>
            <div className="flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} aria-label={`${n} stars`} onClick={() => setRating(n)}>
                  <Star className={cn("h-9 w-9", n <= rating ? "fill-primary text-primary" : "text-muted-foreground")} />
                </button>
              ))}
            </div>
            <Textarea placeholder="Anything else to tell us?" value={comment} onChange={(e) => setComment(e.target.value)} />
            <Button className="w-full" onClick={send}>Send feedback</Button>
          </>
        )}
      </div>
    </div>
  );
}
