import { splitMentions } from "@/lib/mentions";

/** Renders plain text with @mentions highlighted. Never interprets HTML. */
export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={className ?? "whitespace-pre-wrap break-words"}>
      {splitMentions(text).map((p, i) =>
        p.kind === "text" ? (
          <span key={i}>{p.text}</span>
        ) : (
          <span key={i} className="rounded bg-primary-soft px-1 font-medium text-primary">
            @{p.name}
          </span>
        ),
      )}
    </p>
  );
}
