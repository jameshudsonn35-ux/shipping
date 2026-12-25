import { Paperclip } from "lucide-react";
import type { ticketMessages } from "@/db/schema";
import { formatDateTime } from "@/lib/format";

export function TicketThread({ messages, customer, staffView }: { messages: (typeof ticketMessages.$inferSelect)[]; customer: string; staffView: boolean }) {
  return (
    <ol className="space-y-4">
      {messages.filter((message) => staffView || !message.internal).map((message) => (
        <li key={message.id} className={`max-w-[85%] rounded-card border p-4 ${message.internal ? "ml-auto border-dashed border-burnt/50 bg-burnt-wash" : message.fromStaff ? (staffView ? "ml-auto border-ink bg-ink text-cream" : "border-sand bg-white") : staffView ? "border-sand bg-white" : "ml-auto border-ink bg-ink text-cream"}`}>
          <p className="text-sm font-semibold">{message.internal ? "Internal note" : message.fromStaff ? "Portolan support" : customer}<span className="ml-2 font-normal opacity-70">{formatDateTime(message.createdAt)}</span></p>
          <p className="mt-1.5 whitespace-pre-wrap">{message.body}</p>
          {message.fileId && <a href={`/api/files/${message.fileId}`} target="_blank" className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4"><Paperclip className="size-4" aria-hidden="true" />Open attachment</a>}
        </li>
      ))}
    </ol>
  );
}
