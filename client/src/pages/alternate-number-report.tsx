import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Phone, CheckCircle, XCircle, Copy, Send, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type AlternateEntry = {
  id: string;
  phoneNumber: string;
  alternatePhone: string;
  campaignName: string;
  outcome: string | null;
  ivrPath: string | null;
  startedAt: string;
  duration: number | null;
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

function smsStatus(outcome: string | null) {
  if (outcome === "accepted") return { label: "SMS Sent", variant: "default" as const, icon: CheckCircle };
  if (outcome === "accepted-sms-failed") return { label: "SMS Failed", variant: "destructive" as const, icon: XCircle };
  return { label: "Unknown", variant: "secondary" as const, icon: AlertCircle };
}

export default function AlternateNumberReport() {
  const { data: entries = [], isLoading } = useQuery<AlternateEntry[]>({
    queryKey: ["/api/reports/alternate-numbers"],
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const sendSmsMutation = useMutation({
    mutationFn: (phoneNumber: string) =>
      apiRequest("POST", "/api/calls/send-sms", { phoneNumber }),
    onSuccess: () => {
      toast({ title: "SMS sent successfully" });
      queryClient.invalidateQueries({ queryKey: ["/api/reports/alternate-numbers"] });
    },
    onError: () => {
      toast({ title: "Failed to send SMS", variant: "destructive" });
    },
  });

  const failed = entries.filter(e => e.outcome === "accepted-sms-failed");
  const sent = entries.filter(e => e.outcome === "accepted");

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied to clipboard" });
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Alternate Number Report</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Customers who entered a different phone number during the call to receive their training SMS
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10">
                <Phone className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{entries.length}</p>
                <p className="text-xs text-muted-foreground">Total Alternate Numbers</p>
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
                <p className="text-2xl font-bold">{sent.length}</p>
                <p className="text-xs text-muted-foreground">SMS Sent</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-destructive/10">
                <XCircle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold">{failed.length}</p>
                <p className="text-xs text-muted-foreground">SMS Failed</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Loading data...
          </CardContent>
        </Card>
      ) : entries.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No alternate numbers recorded yet. When customers press 5 and enter a different number, they will appear here.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {failed.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-destructive uppercase tracking-wide flex items-center gap-2">
                <XCircle className="h-4 w-4" />
                SMS Failed — Needs Manual Follow-up ({failed.length})
              </h2>
              {failed.map(entry => (
                <AlternateCard
                  key={entry.id}
                  entry={entry}
                  onCopy={copyToClipboard}
                  onResend={num => sendSmsMutation.mutate(num)}
                  isSending={sendSmsMutation.isPending}
                  highlight
                />
              ))}
            </div>
          )}

          {sent.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                SMS Sent Successfully ({sent.length})
              </h2>
              {sent.map(entry => (
                <AlternateCard
                  key={entry.id}
                  entry={entry}
                  onCopy={copyToClipboard}
                  onResend={num => sendSmsMutation.mutate(num)}
                  isSending={sendSmsMutation.isPending}
                  highlight={false}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AlternateCard({
  entry,
  onCopy,
  onResend,
  isSending,
  highlight,
}: {
  entry: AlternateEntry;
  onCopy: (text: string) => void;
  onResend: (phone: string) => void;
  isSending: boolean;
  highlight: boolean;
}) {
  const status = smsStatus(entry.outcome);
  const StatusIcon = status.icon;

  return (
    <Card
      data-testid={`card-alternate-${entry.id}`}
      className={highlight ? "border-destructive/40" : ""}
    >
      <CardContent className="pt-4 pb-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={status.variant} data-testid={`status-sms-${entry.id}`}>
                <StatusIcon className="h-3 w-3 mr-1" />
                {status.label}
              </Badge>
              <Badge variant="outline" className="text-xs">{entry.campaignName}</Badge>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground w-28 shrink-0">Called Number:</span>
                <span className="font-medium" data-testid={`text-called-${entry.id}`}>
                  {formatPhone(entry.phoneNumber)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground w-28 shrink-0">Alternate Number:</span>
                <span className="font-semibold text-primary" data-testid={`text-alternate-${entry.id}`}>
                  {formatPhone(entry.alternatePhone)}
                </span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Call on {format(new Date(entry.startedAt), "MMM d, yyyy h:mm a")}
              {entry.duration ? ` · ${entry.duration}s` : ""}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onCopy(entry.alternatePhone)}
              data-testid={`button-copy-${entry.id}`}
            >
              <Copy className="h-4 w-4 mr-1" />
              Copy Number
            </Button>
            {entry.outcome === "accepted-sms-failed" && (
              <Button
                size="sm"
                onClick={() => onResend(entry.alternatePhone)}
                disabled={isSending}
                data-testid={`button-resend-${entry.id}`}
              >
                <Send className="h-4 w-4 mr-1" />
                {isSending ? "Sending..." : "Resend SMS"}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
