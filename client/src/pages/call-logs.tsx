import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Phone, CheckCircle, XCircle, Clock } from "lucide-react";
import type { CallLog } from "@shared/schema";
import { Input } from "@/components/ui/input";
import { useState } from "react";

export default function CallLogs() {
  const [searchQuery, setSearchQuery] = useState("");

  const { data: callLogs = [], isLoading } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
  });

  const filteredLogs = callLogs.filter((log) =>
    log.phoneNumber.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getOutcomeIcon = (outcome: string | null) => {
    switch (outcome) {
      case "accepted":
        return <CheckCircle className="h-4 w-4 text-chart-2" />;
      case "declined":
        return <XCircle className="h-4 w-4 text-destructive" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getOutcomeBadge = (log: CallLog) => {
    if (log.outcome === "accepted") {
      return (
        <Badge variant="default" className="bg-chart-2 text-white">
          <CheckCircle className="mr-1 h-3 w-3" />
          Accepted
        </Badge>
      );
    }
    if (log.outcome === "declined") {
      return (
        <Badge variant="destructive">
          <XCircle className="mr-1 h-3 w-3" />
          Declined
        </Badge>
      );
    }
    if (log.outcome === "no-answer") {
      return <Badge variant="secondary">No Answer</Badge>;
    }
    return <Badge variant="outline">{log.status}</Badge>;
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Call Logs</h1>
            <p className="text-sm text-muted-foreground">
              View detailed history of all dialing activity
            </p>
          </div>
        </div>

        <div className="flex gap-4">
          <Input
            placeholder="Search by phone number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="max-w-sm font-mono"
            data-testid="input-search-logs"
          />
        </div>

        {isLoading ? (
          <Card>
            <CardContent className="p-0">
              <div className="divide-y">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4 p-4">
                    <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-48 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : filteredLogs.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <Phone className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="mb-2 text-lg font-medium">
                {searchQuery ? "No matching calls" : "No call logs yet"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {searchQuery
                  ? "Try adjusting your search query"
                  : "Call logs will appear here once you start campaigns"}
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">Call History</CardTitle>
              <CardDescription>
                {filteredLogs.length} {filteredLogs.length === 1 ? "call" : "calls"}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-4 p-4"
                    data-testid={`call-log-${log.id}`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                      {getOutcomeIcon(log.outcome)}
                    </div>
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-sm font-medium">{log.phoneNumber}</p>
                        {getOutcomeBadge(log)}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Started: {new Date(log.startedAt).toLocaleString()}
                      </p>
                      {log.duration && (
                        <p className="text-xs text-muted-foreground">
                          Duration: {Math.floor(log.duration / 60)}m {log.duration % 60}s
                        </p>
                      )}
                      {log.ivrPath && (
                        <p className="text-xs text-muted-foreground">
                          IVR Path: {log.ivrPath}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
