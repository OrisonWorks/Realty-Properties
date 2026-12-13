import { fmtDateTime } from "@/lib/format";

type Msg = { id: string; author: string; mine: boolean; staff: boolean; message: string; createdAt: Date };

export function QueryThread({ messages }: { messages: Msg[] }) {
  return (
    <div className="space-y-3">
      {messages.map((m) => (
        <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
          <div className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${m.staff ? "bg-brand-light text-ink" : "bg-slate-100 text-ink"} ${m.mine ? "rounded-br-sm" : "rounded-bl-sm"}`}>
            <div className="mb-1 flex justify-between gap-4 text-xs">
              <b className={m.staff ? "text-brand" : "text-ink"}>{m.author}</b>
              <span className="text-muted">{fmtDateTime(m.createdAt)}</span>
            </div>
            <p className="whitespace-pre-line">{m.message}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
