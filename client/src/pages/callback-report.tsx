import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Phone, Clock, CheckCircle, XCircle, AlertCircle, PhoneCall } from "lucide-react";
import { format } from "date-fns";

type CallbackEntry = {
  id: string;
  phoneNumber: string;
  campaignName: string;
  campaignId: string;
  ivrPath: string | null;
  outcome: string | null;
  callbackScheduledFor: string | null;
  callbackCompleted: boolean | null;
  startedAt: string;
  duration: number | null;
  followUpLog: {
    outcome: string | null;
    startedAt: string;
    duration: number | null;
    ivrPath: string | null;
  } | null;
};

function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

function outcomeLabel(outcome: string | null) {
  if (!outcome) return { label: "Unknown", variant: "secondary" as const };
  const map: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    "callback-scheduled": { label: "Pending", variant: "outline" },
    "accepted": { label: "Accepted Training", variant: "default" },
    "accepted-sms-failed": { label: "Accepted (SMS Failed)", variant: "outline" },
    "not-interested": { label: "Not Interested", variant: "destructive" },
    "callback-scheduled-again": { label: "Callback Again", variant: "secondary" },
    "no-answer": { label: "No Answer", variant: "secondary" },
    "voicemail": { label: "Voicemail", variant: "secondary" },
  };
  return map[outcome] || { label: outcome, variant: "secondary" as const };
}

export default function CallbackReport() {
  const { data: callbacks = [], isLoading } = useQuery<CallbackEntry[]>({
    queryKey: ["/api/reports/callbacks"],
  });

  const pending = callbacks.filter(c => !c.callbackCompleted);
  const completed = callbacks.filter(c => c.callbackCompleted);
  const successful = completed.filter(c => c.followUpLog?.outcome === "accepted" || c.followUpLog?.outcome === "accepted-sms-failed");

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Callback Report</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Customers who chose to be called back (Option 4) — scheduled 3 working days later
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10">
                <PhoneCall className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{callbacks.length}</p>
                <p className="text-xs text-muted-foreground">Total Callbacks</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-yellow-500/10">
                <Clock className="h-5 w-5 text-yellow-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{pending.length}</p>
                <p className="text-xs text-muted-foreground">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-green-500/10">
                <CheckCircle className="h-5 w-5 text-green-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{completed.length}</p>
                <p className="text-xs text-muted-foreground">Called Back</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-blue-500/10">
                <CheckCircle className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{successful.length}</p>
                <p className="text-xs text-muted-foreground">Accepted Training</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Loading callback data...
          </CardContent>
        </Card>
      ) : callbacks.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No callback requests yet. When customers press Option 4, they will appear here.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                <Clock className="h-4 w-4 text-yellow-500" />
                Pending Callbacks ({pending.length})
              </h2>
              {pending.map(entry => (
                <CallbackCard key={entry.id} entry={entry} />
              ))}
            </div>
          )}

          {completed.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                Completed Callbacks ({completed.length})
              </h2>
              {completed.map(entry => (
                <CallbackCard key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CallbackCard({ entry }: { entry: CallbackEntry }) {
  const followOutcome = outcomeLabel(entry.followUpLog?.outcome ?? null);

  return (
    <Card data-testid={`card-callback-${entry.id}`}>
      <CardContent className="pt-4 pb-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium" data-testid={`text-phone-${entry.id}`}>
                {formatPhone(entry.phoneNumber)}
              </span>
              <Badge variant="outline" className="text-xs">{entry.campaignName}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Chose callback on{" "}
              <span className="font-medium text-foreground">
                {format(new Date(entry.startedAt), "MMM d, yyyy h:mm a")}
              </span>
            </p>
            {entry.callbackScheduledFor && (
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Scheduled for{" "}
                <span className="font-medium text-foreground">
                  {format(new Date(entry.callbackScheduledFor), "MMM d, yyyy")}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-2 md:items-end">
            {!entry.callbackCompleted ? (
              <Badge variant="outline" data-testid={`status-callback-${entry.id}`}>
                <Clock className="h-3 w-3 mr-1" />
                Pending
              </Badge>
            ) : (
              <Badge variant="default" data-testid={`status-callback-${entry.id}`}>
                <CheckCircle className="h-3 w-3 mr-1" />
                Called Back
              </Badge>
            )}

            {entry.followUpLog && (
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs space-y-1">
                <p className="text-muted-foreground font-medium">Follow-up Result</p>
                <div className="flex items-center gap-2">
                  <Badge variant={followOutcome.variant} className="text-xs">
                    {followOutcome.label}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Called on {format(new Date(entry.followUpLog.startedAt), "MMM d, yyyy h:mm a")}
                  {entry.followUpLog.duration ? ` · ${entry.followUpLog.duration}s` : ""}
                </p>
              </div>
            )}

            {entry.callbackCompleted && !entry.followUpLog && (
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Call was placed — result tracking in progress
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
