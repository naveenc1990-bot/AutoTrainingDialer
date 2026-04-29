import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Phone, Clock, CheckCircle, PhoneCall, Voicemail, PhoneMissed, PhoneOff, PlayCircle } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type FollowUpLog = {
  outcome: string | null;
  startedAt: string;
  duration: number | null;
  ivrPath: string | null;
  answeringMachineDetection: string | null;
  status: string | null;
};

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
  followUpLog: FollowUpLog | null;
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

function getFollowUpResult(log: FollowUpLog): {
  label: string;
  detail: string;
  variant: "default" | "secondary" | "destructive" | "outline";
  icon: React.ElementType;
} {
  const amd = log.answeringMachineDetection?.toLowerCase() ?? "";
  const outcome = log.outcome ?? "";
  const status = log.status ?? "";

  if (amd.includes("machine") || outcome === "voicemail" || status === "voicemail") {
    return {
      label: "Went to Voicemail",
      detail: "Call connected to voicemail — person did not answer",
      variant: "secondary",
      icon: Voicemail,
    };
  }

  if (outcome === "no-answer" || status === "no-answer" || amd.includes("noAnswer")) {
    return {
      label: "No Answer",
      detail: "Phone rang but nobody picked up",
      variant: "secondary",
      icon: PhoneMissed,
    };
  }

  if (outcome === "abandoned" || (status === "completed" && !outcome)) {
    return {
      label: "Picked Up — No Option Chosen",
      detail: "Person answered the call but hung up without pressing any option",
      variant: "outline",
      icon: PhoneOff,
    };
  }

  if (outcome === "accepted" || outcome === "accepted-sms-failed") {
    return {
      label: "Accepted Training",
      detail: "Person answered and pressed Option 1",
      variant: "default",
      icon: CheckCircle,
    };
  }

  if (outcome === "not-interested") {
    return {
      label: "Not Interested",
      detail: "Person answered and opted out",
      variant: "destructive",
      icon: PhoneOff,
    };
  }

  if (outcome === "callback-scheduled") {
    return {
      label: "Requested Another Callback",
      detail: "Person answered and chose callback again",
      variant: "secondary",
      icon: Clock,
    };
  }

  return {
    label: outcome || status || "Unknown",
    detail: "Result recorded from the follow-up call",
    variant: "secondary",
    icon: Phone,
  };
}

export default function CallbackReport() {
  const { data: callbacks = [], isLoading } = useQuery<CallbackEntry[]>({
    queryKey: ["/api/reports/callbacks"],
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const dialNowMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/callbacks/dial-now", {}),
    onSuccess: async (res: any) => {
      const data = await res.json();
      toast({
        title: `Dialing started`,
        description: `${data.success} calls initiated${data.failed > 0 ? `, ${data.failed} failed` : ""}`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/reports/callbacks"] });
    },
    onError: () => {
      toast({ title: "Failed to start calls", variant: "destructive" });
    },
  });

  const pending = callbacks.filter(c => !c.callbackCompleted);
  const completed = callbacks.filter(c => c.callbackCompleted);
  const successful = completed.filter(c =>
    c.followUpLog?.outcome === "accepted" || c.followUpLog?.outcome === "accepted-sms-failed"
  );
  const wentToVoicemail = completed.filter(c => {
    const amd = c.followUpLog?.answeringMachineDetection?.toLowerCase() ?? "";
    return amd.includes("machine") || c.followUpLog?.outcome === "voicemail";
  });
  const pickedUpNoOption = completed.filter(c => c.followUpLog?.outcome === "abandoned");

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Callback Report</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Customers who chose to be called back (Option 4) — scheduled 3 working days later
          </p>
        </div>
        {pending.length > 0 && (
          <Button
            onClick={() => dialNowMutation.mutate()}
            disabled={dialNowMutation.isPending}
            data-testid="button-dial-callbacks-now"
          >
            <PlayCircle className="h-4 w-4 mr-2" />
            {dialNowMutation.isPending
              ? `Dialing ${pending.length} callbacks...`
              : `Dial All ${pending.length} Callbacks Now`}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex flex-col gap-1">
              <p className="text-2xl font-bold">{callbacks.length}</p>
              <p className="text-xs text-muted-foreground">Total Callbacks</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex flex-col gap-1">
              <p className="text-2xl font-bold text-yellow-500">{pending.length}</p>
              <p className="text-xs text-muted-foreground">Pending</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex flex-col gap-1">
              <p className="text-2xl font-bold text-green-500">{successful.length}</p>
              <p className="text-xs text-muted-foreground">Accepted Training</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex flex-col gap-1">
              <p className="text-2xl font-bold text-muted-foreground">{wentToVoicemail.length}</p>
              <p className="text-xs text-muted-foreground">Went to Voicemail</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex flex-col gap-1">
              <p className="text-2xl font-bold text-orange-500">{pickedUpNoOption.length}</p>
              <p className="text-xs text-muted-foreground">Picked Up, No Option</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-5">
            <div className="flex flex-col gap-1">
              <p className="text-2xl font-bold">{completed.length}</p>
              <p className="text-xs text-muted-foreground">Total Called Back</p>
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
        <div className="space-y-6">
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
  const result = entry.followUpLog ? getFollowUpResult(entry.followUpLog) : null;
  const ResultIcon = result?.icon ?? Phone;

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
                Pending — waiting for scheduled date
              </Badge>
            ) : (
              <Badge variant="default" data-testid={`status-callback-${entry.id}`}>
                <CheckCircle className="h-3 w-3 mr-1" />
                Called Back
              </Badge>
            )}

            {result && entry.followUpLog && (
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs space-y-1 max-w-xs">
                <p className="text-muted-foreground font-medium">Follow-up Result</p>
                <div className="flex items-center gap-2">
                  <Badge variant={result.variant} className="text-xs">
                    <ResultIcon className="h-3 w-3 mr-1" />
                    {result.label}
                  </Badge>
                </div>
                <p className="text-muted-foreground">{result.detail}</p>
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
