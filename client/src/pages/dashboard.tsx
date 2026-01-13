import { useQuery } from "@tanstack/react-query";
import { StatsCard } from "@/components/stats-card";
import { Phone, Calendar, CheckCircle, XCircle, Users, PhoneCall, Plus, Download, Filter } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import type { CallLog, Campaign, Appointment } from "@shared/schema";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function Dashboard() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState("all");
  const { toast } = useToast();
  const { data: campaigns = [], isLoading: campaignsLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const { data: callLogs = [], isLoading: callLogsLoading } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
  });

  const { data: appointments = [], isLoading: appointmentsLoading } = useQuery<Appointment[]>({
    queryKey: ["/api/appointments"],
  });

  // Filter data based on selected campaign
  const filteredCallLogs = selectedCampaign === "all" 
    ? callLogs 
    : callLogs.filter(log => log.campaignId === selectedCampaign);
  
  const filteredAppointments = selectedCampaign === "all"
    ? appointments
    : appointments.filter(apt => {
        const callLog = callLogs.find(log => log.phoneNumber === apt.phoneNumber);
        return callLog?.campaignId === selectedCampaign;
      });

  const activeCampaigns = campaigns.filter(c => c.status === "active").length;
  const totalCalls = filteredCallLogs.length;
  const scheduledAppointments = filteredAppointments.filter(a => a.status === "scheduled").length;
  const completedCalls = filteredCallLogs.filter(c => c.status === "completed").length;
  
  const successfulOutcomes = [
    "accepted", 
    "accepted-sms-failed", 
    "rsl_emailed", 
    "already_shipped", 
    "rsl_email_requested",
    "declined-link-sent",
    "transferred_to_support",
    "callback_requested"
  ];
  
  const unsuccessfulOutcomes = ["declined", "do-not-call"];
  const abandonedOutcomes = ["abandoned"];
  
  const successfulCalls = filteredCallLogs.filter(c => successfulOutcomes.includes(c.outcome || "")).length;
  const declinedCalls = filteredCallLogs.filter(c => unsuccessfulOutcomes.includes(c.outcome || "")).length;
  const abandonedCalls = filteredCallLogs.filter(c => abandonedOutcomes.includes(c.outcome || "")).length;

  const answeredCalls = successfulCalls + declinedCalls + abandonedCalls;
  const successRate = answeredCalls > 0 ? Math.round((successfulCalls / answeredCalls) * 100) : 0;

  const trainingCampaigns = campaigns.filter(c => c.type === "training");
  const trainingCalls = filteredCallLogs.filter(log => {
    const campaign = campaigns.find(c => c.id === log.campaignId);
    return campaign?.type === "training";
  });
  
  const trainingStats = {
    option1: trainingCalls.filter(c => c.outcome === "accepted" || c.outcome === "accepted-sms-failed").length,
    option2: trainingCalls.filter(c => c.outcome === "declined" || c.outcome === "declined-link-sent").length,
    option3: trainingCalls.filter(c => c.outcome === "do-not-call").length,
    option4: trainingCalls.filter(c => c.outcome === "callback-scheduled").length,
  };

  const recentCalls = filteredCallLogs.slice(0, 10);

  const isLoading = campaignsLoading || callLogsLoading || appointmentsLoading;

  const exportCallLogs = () => {
    if (filteredCallLogs.length === 0) return;
    
    const headers = ["Campaign", "Phone", "Status", "Outcome", "Duration", "AMD", "Started"].join(",");
    const rows = filteredCallLogs.map(log => {
      const campaign = campaigns.find(c => c.id === log.campaignId);
      return [
        campaign?.name || "N/A",
        log.phoneNumber,
        log.status,
        log.outcome || "N/A",
        log.duration || 0,
        log.answeringMachineDetection || "N/A",
        new Date(log.startedAt).toLocaleString()
      ].map(val => 
        typeof val === "string" && val.includes(",") ? `"${val}"` : val
      ).join(",");
    });
    const csv = [headers, ...rows].join("\n");
    
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `call-logs-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const createAppointmentMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest("POST", "/api/appointments", {
        callLogId: "manual-entry",
        contactId: "manual-entry",
        phoneNumber,
        name: name || "Manual Entry",
        date,
        timeSlot,
        status: "scheduled",
        confirmationSent: false,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/appointments"] });
      setDialogOpen(false);
      setPhoneNumber("");
      setName("");
      setDate("");
      setTimeSlot("");
      toast({
        title: "Success",
        description: "Appointment created successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create appointment",
        variant: "destructive",
      });
    },
  });

  const handleCreateAppointment = () => {
    if (!phoneNumber || !date || !timeSlot) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }
    createAppointmentMutation.mutate();
  };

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

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
            <SelectTrigger className="w-[250px]" data-testid="select-campaign-dashboard">
              <SelectValue placeholder="All campaigns" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All campaigns</SelectItem>
              {campaigns.map((campaign) => (
                <SelectItem key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedCampaign !== "all" && (
            <p className="text-sm text-muted-foreground">
              Showing data for selected campaign
            </p>
          )}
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
              description={`${successfulCalls} successful, ${declinedCalls} declined, ${abandonedCalls} no action - disconnected`}
            />
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-4">
              <CardTitle className="text-lg font-medium">Recent Call Activity</CardTitle>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={exportCallLogs}
                disabled={filteredCallLogs.length === 0}
                data-testid="button-export-calls-dashboard"
              >
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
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
                          {successfulOutcomes.includes(call.outcome || "") && (
                            <Badge variant="default" className="bg-chart-2 text-white">
                              <CheckCircle className="mr-1 h-3 w-3" />
                              Successful
                            </Badge>
                          )}
                          {unsuccessfulOutcomes.includes(call.outcome || "") && (
                            <Badge variant="destructive">
                              <XCircle className="mr-1 h-3 w-3" />
                              Declined
                            </Badge>
                          )}
                          {abandonedOutcomes.includes(call.outcome || "") && (
                            <Badge variant="secondary">No Action - Disconnected</Badge>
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

          {trainingCalls.length > 0 && (
            <Card>
              <CardHeader className="space-y-0 pb-2">
                <CardTitle className="text-lg font-medium">Training Campaign Report</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Option 1: Schedule Training</p>
                      <p className="text-xs text-muted-foreground">Accepted training invitation</p>
                    </div>
                    <p className="text-2xl font-bold text-chart-2">{trainingStats.option1}</p>
                  </div>
                  <div className="h-1 w-full rounded-full bg-muted">
                    <div className="h-1 rounded-full bg-chart-2" style={{ width: `${trainingCalls.length > 0 ? (trainingStats.option1 / trainingCalls.length) * 100 : 0}%` }} />
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Option 2: Skip Training</p>
                      <p className="text-xs text-muted-foreground">Declined training invitation</p>
                    </div>
                    <p className="text-2xl font-bold text-chart-4">{trainingStats.option2}</p>
                  </div>
                  <div className="h-1 w-full rounded-full bg-muted">
                    <div className="h-1 rounded-full bg-chart-4" style={{ width: `${trainingCalls.length > 0 ? (trainingStats.option2 / trainingCalls.length) * 100 : 0}%` }} />
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Option 3: Do Not Call</p>
                      <p className="text-xs text-muted-foreground">Opted out of calls</p>
                    </div>
                    <p className="text-2xl font-bold text-chart-5">{trainingStats.option3}</p>
                  </div>
                  <div className="h-1 w-full rounded-full bg-muted">
                    <div className="h-1 rounded-full bg-chart-5" style={{ width: `${trainingCalls.length > 0 ? (trainingStats.option3 / trainingCalls.length) * 100 : 0}%` }} />
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Option 4: Callback Scheduled</p>
                      <p className="text-xs text-muted-foreground">Requested callback in 3 days</p>
                    </div>
                    <p className="text-2xl font-bold text-chart-3">{trainingStats.option4}</p>
                  </div>
                  <div className="h-1 w-full rounded-full bg-muted">
                    <div className="h-1 rounded-full bg-chart-3" style={{ width: `${trainingCalls.length > 0 ? (trainingStats.option4 / trainingCalls.length) * 100 : 0}%` }} />
                  </div>
                </div>
                <div className="border-t pt-4 mt-4">
                  <p className="text-xs text-muted-foreground">Total Training Calls: {trainingCalls.length}</p>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-lg font-medium">Upcoming Appointments</CardTitle>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline" data-testid="button-add-appointment">
                    <Plus className="mr-2 h-4 w-4" />
                    Add
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add Appointment Manually</DialogTitle>
                    <DialogDescription>
                      Create a manual appointment entry for demo purposes. This will sync automatically once Microsoft Outlook is approved.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone Number *</Label>
                      <Input
                        id="phone"
                        placeholder="+1234567890"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        data-testid="input-phone"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="name">Name</Label>
                      <Input
                        id="name"
                        placeholder="Customer Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        data-testid="input-name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="date">Date *</Label>
                      <Input
                        id="date"
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        data-testid="input-date"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="timeSlot">Time Slot *</Label>
                      <Input
                        id="timeSlot"
                        placeholder="2:00 PM - 2:30 PM"
                        value={timeSlot}
                        onChange={(e) => setTimeSlot(e.target.value)}
                        data-testid="input-timeslot"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        onClick={handleCreateAppointment}
                        disabled={createAppointmentMutation.isPending}
                        data-testid="button-create-appointment"
                      >
                        {createAppointmentMutation.isPending ? "Creating..." : "Create Appointment"}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setDialogOpen(false)}
                        data-testid="button-cancel"
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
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
              ) : filteredAppointments.filter(a => a.status === "scheduled").length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Calendar className="mb-4 h-12 w-12 text-muted-foreground opacity-50" />
                  <p className="text-sm text-muted-foreground">No appointments scheduled</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Appointments will appear here when scheduled
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredAppointments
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
