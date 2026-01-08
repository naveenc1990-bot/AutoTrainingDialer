import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line } from "recharts";
import type { CallLog, Campaign, Appointment } from "@shared/schema";
import { TrendingUp, TrendingDown, Phone, CheckCircle, XCircle, Calendar as CalendarIcon, Download, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, startOfDay, endOfDay, subDays } from "date-fns";

export default function Reports() {
  const [dateRange, setDateRange] = useState("all");
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [customDate, setCustomDate] = useState<Date | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const { data: callLogs = [], isLoading: logsLoading } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
  });

  const { data: campaigns = [], isLoading: campaignsLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const { data: appointments = [], isLoading: appointmentsLoading } = useQuery<Appointment[]>({
    queryKey: ["/api/appointments"],
  });

  const isLoading = logsLoading || campaignsLoading || appointmentsLoading;

  const filterCallLogsByDate = (logs: CallLog[]) => {
    const now = new Date();
    
    switch (dateRange) {
      case "today": {
        const todayStart = startOfDay(now);
        const todayEnd = endOfDay(now);
        return logs.filter(log => {
          const logDate = new Date(log.startedAt);
          return logDate >= todayStart && logDate <= todayEnd;
        });
      }
      case "yesterday": {
        const yesterdayStart = startOfDay(subDays(now, 1));
        const yesterdayEnd = endOfDay(subDays(now, 1));
        return logs.filter(log => {
          const logDate = new Date(log.startedAt);
          return logDate >= yesterdayStart && logDate <= yesterdayEnd;
        });
      }
      case "custom": {
        if (!customDate) return logs;
        const customStart = startOfDay(customDate);
        const customEnd = endOfDay(customDate);
        return logs.filter(log => {
          const logDate = new Date(log.startedAt);
          return logDate >= customStart && logDate <= customEnd;
        });
      }
      case "7d":
        return logs.filter(log => new Date(log.startedAt) >= subDays(now, 7));
      case "30d":
        return logs.filter(log => new Date(log.startedAt) >= subDays(now, 30));
      case "90d":
        return logs.filter(log => new Date(log.startedAt) >= subDays(now, 90));
      default:
        return logs;
    }
  };

  const filterCallLogsByCampaign = (logs: CallLog[]) => {
    if (selectedCampaign === "all") return logs;
    return logs.filter(log => log.campaignId === selectedCampaign);
  };

  const filteredLogs = filterCallLogsByCampaign(filterCallLogsByDate(callLogs));

  const exportToCSV = (data: any[], filename: string) => {
    if (data.length === 0) return;
    
    const headers = Object.keys(data[0]).join(",");
    const rows = data.map(obj => 
      Object.values(obj).map(val => 
        typeof val === "string" && val.includes(",") ? `"${val}"` : val
      ).join(",")
    );
    const csv = [headers, ...rows].join("\n");
    
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const exportCallLogs = () => {
    const data = filteredLogs.map(log => ({
      Phone: log.phoneNumber,
      Status: log.status,
      Outcome: log.outcome || "N/A",
      Duration: log.duration || 0,
      AMD: log.answeringMachineDetection || "N/A",
      Started: new Date(log.startedAt).toLocaleString(),
    }));
    exportToCSV(data, `call-logs-${new Date().toISOString().split("T")[0]}.csv`);
  };

  const exportAppointments = () => {
    const data = appointments.map(apt => ({
      Name: apt.name || "N/A",
      Phone: apt.phoneNumber,
      Date: apt.date,
      Time: apt.timeSlot,
      Status: apt.status,
      Confirmed: apt.confirmationSent ? "Yes" : "No",
      Created: new Date(apt.createdAt).toLocaleString(),
    }));
    exportToCSV(data, `appointments-${new Date().toISOString().split("T")[0]}.csv`);
  };

  const totalCalls = filteredLogs.length;
  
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
  
  const successfulCalls = filteredLogs.filter(c => successfulOutcomes.includes(c.outcome || "")).length;
  const declinedCalls = filteredLogs.filter(c => unsuccessfulOutcomes.includes(c.outcome || "")).length;
  const abandonedCalls = filteredLogs.filter(c => abandonedOutcomes.includes(c.outcome || "")).length;
  const noAnswerCalls = filteredLogs.filter(c => c.outcome === "no-answer").length;
  const answeredCalls = successfulCalls + declinedCalls + abandonedCalls;
  const successRate = answeredCalls > 0 ? ((successfulCalls / answeredCalls) * 100).toFixed(1) : "0";

  const outcomeData = [
    { name: "Successful", value: successfulCalls, color: "hsl(var(--chart-2))" },
    { name: "Declined", value: declinedCalls, color: "hsl(var(--destructive))" },
    { name: "No Action - Disconnected", value: abandonedCalls, color: "hsl(var(--chart-4))" },
    { name: "No Answer", value: noAnswerCalls, color: "hsl(var(--muted))" },
  ];

  const campaignStats = campaigns.map(campaign => {
    const campaignCalls = filteredLogs.filter(log => log.campaignId === campaign.id);
    const successful = campaignCalls.filter(c => successfulOutcomes.includes(c.outcome || "")).length;
    const declined = campaignCalls.filter(c => unsuccessfulOutcomes.includes(c.outcome || "")).length;
    const abandoned = campaignCalls.filter(c => abandonedOutcomes.includes(c.outcome || "")).length;
    const answered = successful + declined + abandoned;
    return {
      name: campaign.name.length > 20 ? campaign.name.substring(0, 20) + "..." : campaign.name,
      calls: campaignCalls.length,
      successful,
      rate: answered > 0 ? ((successful / answered) * 100).toFixed(0) : "0",
    };
  });

  const callsByDay = filteredLogs.reduce((acc, log) => {
    const date = new Date(log.startedAt).toLocaleDateString();
    acc[date] = (acc[date] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const dailyData = Object.entries(callsByDay)
    .slice(-7)
    .map(([date, count]) => ({ date, calls: count }));

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Reports & Analytics</h1>
            <p className="text-sm text-muted-foreground">
              View performance metrics and campaign insights
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={exportCallLogs} data-testid="button-export-calls">
              <Download className="mr-2 h-4 w-4" />
              Export Calls
            </Button>
            <Button variant="outline" size="sm" onClick={exportAppointments} data-testid="button-export-appointments">
              <Download className="mr-2 h-4 w-4" />
              Export Appointments
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select value={dateRange} onValueChange={(value) => {
              setDateRange(value);
              if (value !== "custom") {
                setCustomDate(undefined);
              }
            }}>
              <SelectTrigger className="w-[180px]" data-testid="select-date-range">
                <SelectValue placeholder="Date range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All time</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
                <SelectItem value="custom">Custom date</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {dateRange === "custom" && (
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="w-[180px] justify-start text-left font-normal" data-testid="button-custom-date">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {customDate ? format(customDate, "PPP") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={customDate}
                  onSelect={(date) => {
                    setCustomDate(date);
                    setCalendarOpen(false);
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          )}
          <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
            <SelectTrigger className="w-[200px]" data-testid="select-campaign">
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
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <p className="text-sm font-medium text-muted-foreground">Total Calls</p>
                <Phone className="h-5 w-5 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{totalCalls}</div>
                <p className="text-xs text-muted-foreground">
                  {dateRange === "all" && "All time"}
                  {dateRange === "today" && "Today"}
                  {dateRange === "yesterday" && "Yesterday"}
                  {dateRange === "7d" && "Last 7 days"}
                  {dateRange === "30d" && "Last 30 days"}
                  {dateRange === "90d" && "Last 90 days"}
                  {dateRange === "custom" && customDate && format(customDate, "PPP")}
                  {dateRange === "custom" && !customDate && "Select a date"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <p className="text-sm font-medium text-muted-foreground">Successful</p>
                <CheckCircle className="h-5 w-5 text-chart-2" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-chart-2">{successfulCalls}</div>
                <p className="text-xs text-muted-foreground">{successRate}% success rate</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <p className="text-sm font-medium text-muted-foreground">Declined</p>
                <XCircle className="h-5 w-5 text-destructive" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-destructive">{declinedCalls}</div>
                <p className="text-xs text-muted-foreground">
                  {totalCalls > 0 ? ((declinedCalls / totalCalls) * 100).toFixed(1) : "0"}% of total
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <p className="text-sm font-medium text-muted-foreground">No Answer</p>
                <Calendar className="h-5 w-5 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{noAnswerCalls}</div>
                <p className="text-xs text-muted-foreground">
                  {totalCalls > 0 ? ((noAnswerCalls / totalCalls) * 100).toFixed(1) : "0"}% of total
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">Call Outcomes</CardTitle>
              <CardDescription>Distribution of call results</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex h-[300px] items-center justify-center">
                  <div className="h-32 w-32 animate-pulse rounded-full bg-muted" />
                </div>
              ) : totalCalls === 0 ? (
                <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
                  No data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={outcomeData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {outcomeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg font-medium">Daily Call Volume</CardTitle>
              <CardDescription>Calls made over the last 7 days</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex h-[300px] items-center justify-center">
                  <div className="h-48 w-full animate-pulse rounded bg-muted" />
                </div>
              ) : dailyData.length === 0 ? (
                <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
                  No data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={dailyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                    />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "6px",
                      }}
                    />
                    <Bar dataKey="calls" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Campaign Performance</CardTitle>
            <CardDescription>Success metrics by campaign</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                    <div className="h-4 flex-1 animate-pulse rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : campaignStats.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm text-muted-foreground">No campaign data available</p>
              </div>
            ) : (
              <div className="space-y-4">
                {campaignStats.map((stat, index) => (
                  <div key={index} className="flex items-center gap-4" data-testid={`campaign-stat-${index}`}>
                    <div className="flex-1">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">{stat.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {stat.successful} successful ({stat.rate}% success rate)
                        </p>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${stat.rate}%` }}
                        />
                      </div>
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
