import { useQuery } from "@tanstack/react-query";
import { StatsCard } from "@/components/stats-card";
import { Phone, Calendar, CheckCircle, XCircle, Users, PhoneCall } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import type { CallLog, Campaign, Appointment } from "@shared/schema";

export default function Dashboard() {
  const { data: campaigns = [], isLoading: campaignsLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const { data: callLogs = [], isLoading: callLogsLoading } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
  });

  const { data: appointments = [], isLoading: appointmentsLoading } = useQuery<Appointment[]>({
    queryKey: ["/api/appointments"],
  });

  const activeCampaigns = campaigns.filter(c => c.status === "active").length;
  const totalCalls = callLogs.length;
  const scheduledAppointments = appointments.filter(a => a.status === "scheduled").length;
  const completedCalls = callLogs.filter(c => c.status === "completed").length;
  const acceptedCalls = callLogs.filter(c => c.outcome === "accepted").length;
  const declinedCalls = callLogs.filter(c => c.outcome === "declined").length;

  const successRate = totalCalls > 0 ? Math.round((acceptedCalls / totalCalls) * 100) : 0;

  const recentCalls = callLogs.slice(0, 10);

  const isLoading = campaignsLoading || callLogsLoading || appointmentsLoading;

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Dashboard</h1>
            <p className="text-sm text-muted-foreground">
              Overview of your IVR dialer campaigns and performance
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/campaigns">
              <Button data-testid="button-new-campaign">
                <PhoneCall className="mr-2 h-4 w-4" />
                New Campaign
              </Button>
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardHeader className="space-y-0 pb-2">
                  <div className="h-4 w-24 animate-pulse rounded bg-muted" />
                </CardHeader>
                <CardContent>
                  <div className="h-8 w-16 animate-pulse rounded bg-muted" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <StatsCard
              title="Active Campaigns"
              value={activeCampaigns}
              icon={PhoneCall}
              description="Currently running"
            />
            <StatsCard
              title="Total Calls"
              value={totalCalls}
              icon={Phone}
              description="All time"
            />
            <StatsCard
              title="Scheduled"
              value={scheduledAppointments}
              icon={Calendar}
              description="Upcoming appointments"
            />
            <StatsCard
              title="Success Rate"
              value={`${successRate}%`}
              icon={CheckCircle}
              description={`${acceptedCalls} accepted, ${declinedCalls} declined`}
            />
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">Recent Call Activity</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="flex items-center gap-4">
                      <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                        <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : recentCalls.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Phone className="mb-4 h-12 w-12 text-muted-foreground opacity-50" />
                  <p className="text-sm text-muted-foreground">No calls yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Start a campaign to begin dialing
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {recentCalls.map((call) => (
                    <div key={call.id} className="flex items-start gap-4" data-testid={`call-${call.id}`}>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                        <Phone className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-mono text-sm font-medium">{call.phoneNumber}</p>
                          {call.outcome === "accepted" && (
                            <Badge variant="default" className="bg-chart-2 text-white">
                              <CheckCircle className="mr-1 h-3 w-3" />
                              Accepted
                            </Badge>
                          )}
                          {call.outcome === "declined" && (
                            <Badge variant="destructive">
                              <XCircle className="mr-1 h-3 w-3" />
                              Declined
                            </Badge>
                          )}
                          {call.outcome === "no-answer" && (
                            <Badge variant="secondary">No Answer</Badge>
                          )}
                          {!call.outcome && (
                            <Badge variant="outline">{call.status}</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {new Date(call.startedAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">Upcoming Appointments</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="flex items-center gap-4">
                      <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                        <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : appointments.filter(a => a.status === "scheduled").length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Calendar className="mb-4 h-12 w-12 text-muted-foreground opacity-50" />
                  <p className="text-sm text-muted-foreground">No appointments scheduled</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Appointments will appear here when scheduled
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {appointments
                    .filter(a => a.status === "scheduled")
                    .slice(0, 5)
                    .map((apt) => (
                      <div key={apt.id} className="flex items-start gap-4" data-testid={`appointment-${apt.id}`}>
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                          <Calendar className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-mono text-sm font-medium">{apt.phoneNumber}</p>
                            <Badge variant="outline">{apt.status}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {apt.date} at {apt.timeSlot}
                          </p>
                          {apt.confirmationSent && (
                            <p className="text-xs text-muted-foreground">
                              Confirmation sent
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
