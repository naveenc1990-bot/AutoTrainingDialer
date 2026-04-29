import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CallLog, Contact, Campaign } from "@shared/schema";
import { Phone, Clock, MapPin, Activity, PhoneCall, CheckCircle, XCircle, PhoneOff } from "lucide-react";
import { useEffect, useState } from "react";

export default function LiveDashboard() {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const { data: callLogs = [], isLoading: logsLoading } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
    refetchInterval: 2000,
  });

  const { data: contacts = [] } = useQuery<Contact[]>({
    queryKey: ["/api/contacts"],
    refetchInterval: 2000,
  });

  const { data: campaigns = [] } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
  const activeCalls = callLogs.filter(log => {
    const isActiveStatus = log.status === "initiated" || log.status === "ringing" || log.status === "in-progress";
    const isRecent = new Date(log.startedAt) >= tenMinutesAgo;
    // If the IVR already got a response (outcome is set), the call effectively ended
    const noOutcomeYet = !log.outcome;
    return isActiveStatus && isRecent && noOutcomeYet;
  });
  const recentCalls = callLogs
    .filter(log => log.status === "completed" || log.status === "no-answer" || log.status === "busy" || !!log.outcome)
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .slice(0, 10);

  const getTimezoneTime = (tz: string) => {
    const tzMap: Record<string, string> = {
      "EST": "America/New_York",
      "CST": "America/Chicago",
      "MST": "America/Denver",
      "PST": "America/Los_Angeles",
      "UTC": "UTC",
    };
    const timezone = tzMap[tz] || "America/New_York";
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(currentTime);
  };

  const getCurrentDialingTimezone = () => {
    const activeCall = activeCalls[0];
    if (!activeCall) return null;
    
    const contact = contacts.find(c => c.phoneNumber === activeCall.phoneNumber);
    return contact?.timezone || "EST";
  };

  const currentDialingTz = getCurrentDialingTimezone();

  const getOutcomeBadge = (outcome: string | null) => {
    switch (outcome) {
      case "accepted":
        return <Badge className="bg-green-500 text-white">Accepted Training</Badge>;
      case "accepted-sms-failed":
        return <Badge className="bg-yellow-500 text-white">Accepted (SMS Failed)</Badge>;
      case "declined":
        return <Badge variant="secondary">Declined</Badge>;
      case "declined-link-sent":
        return <Badge variant="secondary">Declined (Link Sent)</Badge>;
      case "do-not-call":
        return <Badge variant="destructive">Do Not Call</Badge>;
      case "abandoned":
        return <Badge variant="outline">No Action - Disconnected</Badge>;
      case "rsl_emailed":
        return <Badge className="bg-blue-500 text-white">RSL Emailed</Badge>;
      case "transferred_to_support":
        return <Badge className="bg-purple-500 text-white">Transferred</Badge>;
      case "callback_requested":
        return <Badge className="bg-orange-500 text-white">Callback</Badge>;
      case "already_shipped":
        return <Badge className="bg-teal-500 text-white">Already Shipped</Badge>;
      case "no-answer":
        return <Badge variant="outline">No Answer</Badge>;
      default:
        return <Badge variant="outline">{outcome || "In Progress"}</Badge>;
    }
  };

  const getCampaignName = (campaignId: string) => {
    const campaign = campaigns.find(c => c.id === campaignId);
    return campaign?.name || "Unknown";
  };

  const getContactTimezone = (phoneNumber: string) => {
    const contact = contacts.find(c => c.phoneNumber === phoneNumber);
    return contact?.timezone || "EST";
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Live Dialing Dashboard</h1>
            <p className="text-sm text-muted-foreground">
              Real-time view of active calls and dialing progress
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-green-500 animate-pulse" />
            <span className="text-sm font-medium">Live</span>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <p className="text-sm font-medium text-muted-foreground">Active Calls</p>
              <PhoneCall className="h-5 w-5 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-500">{activeCalls.length}</div>
              <p className="text-xs text-muted-foreground">Currently in progress</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <p className="text-sm font-medium text-muted-foreground">Current Timezone</p>
              <MapPin className="h-5 w-5 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{currentDialingTz || "—"}</div>
              <p className="text-xs text-muted-foreground">
                {currentDialingTz ? getTimezoneTime(currentDialingTz) : "No active calls"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <p className="text-sm font-medium text-muted-foreground">Today's Calls</p>
              <Phone className="h-5 w-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">
                {callLogs.filter(log => {
                  const today = new Date();
                  const logDate = new Date(log.startedAt);
                  return logDate.toDateString() === today.toDateString();
                }).length}
              </div>
              <p className="text-xs text-muted-foreground">Since midnight</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
              <p className="text-sm font-medium text-muted-foreground">Server Time</p>
              <Clock className="h-5 w-5 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-mono font-bold">
                {currentTime.toLocaleTimeString()}
              </div>
              <p className="text-xs text-muted-foreground">{currentTime.toLocaleDateString()}</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 md:grid-cols-4">
          {["EST", "CST", "MST", "PST"].map((tz) => (
            <Card key={tz} className={currentDialingTz === tz ? "border-green-500 border-2" : ""}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <p className="text-sm font-medium">{tz}</p>
                {currentDialingTz === tz && <Badge className="bg-green-500">Active</Badge>}
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-mono font-bold">{getTimezoneTime(tz)}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  {contacts.filter(c => c.timezone === tz).length} contacts
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium flex items-center gap-2">
              <PhoneCall className="h-5 w-5 text-green-500 animate-pulse" />
              Active Calls ({activeCalls.length})
            </CardTitle>
            <CardDescription>Calls currently in progress</CardDescription>
          </CardHeader>
          <CardContent>
            {activeCalls.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <PhoneOff className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-sm text-muted-foreground">No active calls at the moment</p>
                <p className="text-xs text-muted-foreground mt-1">Start a campaign to begin dialing</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeCalls.map((call) => (
                  <div
                    key={call.id}
                    className="flex items-center justify-between rounded-lg border p-4 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800"
                    data-testid={`active-call-${call.id}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-500 animate-pulse">
                        <Phone className="h-5 w-5 text-white" />
                      </div>
                      <div>
                        <p className="font-mono font-medium">{call.phoneNumber}</p>
                        <p className="text-sm text-muted-foreground">
                          {getCampaignName(call.campaignId)} • {getContactTimezone(call.phoneNumber)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge className="bg-green-500">{call.status}</Badge>
                      <span className="text-sm text-muted-foreground">
                        Started {new Date(call.startedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Recent Call Results</CardTitle>
            <CardDescription>Last 10 completed calls with their outcomes</CardDescription>
          </CardHeader>
          <CardContent>
            {recentCalls.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm text-muted-foreground">No completed calls yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentCalls.map((call) => (
                  <div
                    key={call.id}
                    className="flex items-center justify-between rounded-lg border p-3"
                    data-testid={`recent-call-${call.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                        {call.outcome === "accepted" ? (
                          <CheckCircle className="h-4 w-4 text-green-500" />
                        ) : call.outcome === "do-not-call" ? (
                          <XCircle className="h-4 w-4 text-destructive" />
                        ) : (
                          <Phone className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <div>
                        <p className="font-mono text-sm">{call.phoneNumber}</p>
                        <p className="text-xs text-muted-foreground">
                          {getContactTimezone(call.phoneNumber)} • {new Date(call.startedAt).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {getOutcomeBadge(call.outcome)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
