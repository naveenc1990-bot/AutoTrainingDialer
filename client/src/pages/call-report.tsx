import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CallLog, Contact, Campaign } from "@shared/schema";
import { Download, Phone, CheckCircle, XCircle, PhoneOff, Clock, Filter, CalendarIcon, RefreshCw } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useMemo } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, startOfYear, endOfYear, subDays } from "date-fns";

type DateRangePreset = "all" | "today" | "yesterday" | "this-week" | "this-month" | "this-quarter" | "this-fy" | "custom" | "custom-range";

function getFinancialYearStart(date: Date): Date {
  const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return new Date(year, 3, 1);
}

function getFinancialYearEnd(date: Date): Date {
  const year = date.getMonth() >= 3 ? date.getFullYear() + 1 : date.getFullYear();
  return new Date(year, 2, 31, 23, 59, 59, 999);
}

function getFinancialQuarterStart(date: Date): Date {
  const month = date.getMonth();
  let quarterStartMonth: number;
  if (month >= 3 && month <= 5) quarterStartMonth = 3;
  else if (month >= 6 && month <= 8) quarterStartMonth = 6;
  else if (month >= 9 && month <= 11) quarterStartMonth = 9;
  else quarterStartMonth = 0;
  
  const year = quarterStartMonth === 0 && month >= 0 && month <= 2 ? date.getFullYear() : date.getFullYear();
  return new Date(year, quarterStartMonth, 1);
}

function getFinancialQuarterEnd(date: Date): Date {
  const month = date.getMonth();
  let quarterEndMonth: number;
  if (month >= 3 && month <= 5) quarterEndMonth = 5;
  else if (month >= 6 && month <= 8) quarterEndMonth = 8;
  else if (month >= 9 && month <= 11) quarterEndMonth = 11;
  else quarterEndMonth = 2;
  
  const year = quarterEndMonth === 2 && month >= 0 && month <= 2 ? date.getFullYear() : date.getFullYear();
  const lastDay = new Date(year, quarterEndMonth + 1, 0).getDate();
  return new Date(year, quarterEndMonth, lastDay, 23, 59, 59, 999);
}

export default function CallReport() {
  const { toast } = useToast();
  const [selectedCampaign, setSelectedCampaign] = useState<string>("all");
  const [outcomeFilter, setOutcomeFilter] = useState<string>("all");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("all");
  const [customDate, setCustomDate] = useState<Date | undefined>(undefined);
  const [customStartDate, setCustomStartDate] = useState<Date | undefined>(undefined);
  const [customEndDate, setCustomEndDate] = useState<Date | undefined>(undefined);

  const dateRange = useMemo(() => {
    const today = new Date();
    switch (datePreset) {
      case "today":
        return { start: startOfDay(today), end: endOfDay(today) };
      case "yesterday":
        const yesterday = subDays(today, 1);
        return { start: startOfDay(yesterday), end: endOfDay(yesterday) };
      case "this-week":
        return { start: startOfWeek(today, { weekStartsOn: 1 }), end: endOfWeek(today, { weekStartsOn: 1 }) };
      case "this-month":
        return { start: startOfMonth(today), end: endOfMonth(today) };
      case "this-quarter":
        return { start: getFinancialQuarterStart(today), end: getFinancialQuarterEnd(today) };
      case "this-fy":
        return { start: getFinancialYearStart(today), end: getFinancialYearEnd(today) };
      case "custom":
        if (customDate) {
          return { start: startOfDay(customDate), end: endOfDay(customDate) };
        }
        return null;
      case "custom-range":
        if (customStartDate && customEndDate) {
          return { start: startOfDay(customStartDate), end: endOfDay(customEndDate) };
        }
        return null;
      default:
        return null;
    }
  }, [datePreset, customDate, customStartDate, customEndDate]);

  const getDatePresetLabel = (preset: DateRangePreset): string => {
    switch (preset) {
      case "today": return "Today";
      case "yesterday": return "Yesterday";
      case "this-week": return "This Week";
      case "this-month": return "This Month";
      case "this-quarter": return "This Quarter (FY)";
      case "this-fy": return "This Financial Year";
      case "custom": return customDate ? format(customDate, "MMM d, yyyy") : "Custom Date";
      case "custom-range": 
        if (customStartDate && customEndDate) {
          return `${format(customStartDate, "MMM d")} - ${format(customEndDate, "MMM d, yyyy")}`;
        }
        return "Custom Range";
      default: return "All dates";
    }
  };

  const { data: callLogs = [], isLoading } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
  });

  const { data: contacts = [] } = useQuery<Contact[]>({
    queryKey: ["/api/contacts"],
  });

  const { data: campaigns = [] } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const getOutcomeLabel = (outcome: string | null): string => {
    switch (outcome) {
      case "accepted": return "Option 1: Accepted Training";
      case "accepted-sms-failed": return "Option 1: Accepted (SMS Failed)";
      case "declined": return "Option 2: Declined";
      case "declined-link-sent": return "Option 2: Declined (Link Sent)";
      case "do-not-call": return "Option 3: Do Not Call";
      case "callback-scheduled": return "Option 4: Callback Scheduled";
      case "abandoned": return "No Action - Disconnected";
      case "rsl_emailed": return "Option 1: RSL Emailed";
      case "transferred_to_support": return "Option 4: Transferred to Support";
      case "callback_requested": return "Option 3: Callback Requested";
      case "already_shipped": return "Option 2: Already Shipped";
      case "rsl_email_requested": return "Option 1: RSL Email Requested";
      case "no-answer": return "No Answer";
      default: return outcome || "In Progress";
    }
  };

  const getOutcomeBadge = (outcome: string | null) => {
    switch (outcome) {
      case "accepted":
      case "accepted-sms-failed":
        return <Badge className="bg-green-500 text-white">Option 1</Badge>;
      case "declined":
      case "declined-link-sent":
      case "already_shipped":
        return <Badge variant="secondary">Option 2</Badge>;
      case "do-not-call":
        return <Badge variant="destructive">Option 3</Badge>;
      case "abandoned":
        return <Badge variant="outline">No Action - Disconnected</Badge>;
      case "rsl_emailed":
      case "rsl_email_requested":
        return <Badge className="bg-blue-500 text-white">Option 1</Badge>;
      case "transferred_to_support":
        return <Badge className="bg-purple-500 text-white">Option 4</Badge>;
      case "callback_requested":
        return <Badge className="bg-orange-500 text-white">Option 3</Badge>;
      case "callback-scheduled":
        return <Badge className="bg-cyan-500 text-white">Option 4</Badge>;
      case "no-answer":
        return <Badge variant="outline">No Answer</Badge>;
      default:
        return <Badge variant="outline">Pending</Badge>;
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

  const filteredLogs = callLogs
    .filter(log => selectedCampaign === "all" || log.campaignId === selectedCampaign)
    .filter(log => {
      if (dateRange) {
        const logDate = new Date(log.startedAt);
        return logDate >= dateRange.start && logDate <= dateRange.end;
      }
      return true;
    })
    .filter(log => {
      if (outcomeFilter === "all") return true;
      if (outcomeFilter === "accepted") return log.outcome === "accepted" || log.outcome === "accepted-sms-failed";
      if (outcomeFilter === "declined") return log.outcome === "declined" || log.outcome === "declined-link-sent";
      if (outcomeFilter === "dnc") return log.outcome === "do-not-call";
      if (outcomeFilter === "callback") return log.outcome === "callback-scheduled";
      if (outcomeFilter === "abandoned") return log.outcome === "abandoned";
      if (outcomeFilter === "no-answer") return log.outcome === "no-answer" || log.status === "no-answer";
      if (outcomeFilter === "in-progress") return log.status === "initiated" || log.status === "ringing" || log.status === "in-progress";
      return true;
    })
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  const uniqueNumbers = new Set(filteredLogs.map(l => l.phoneNumber)).size;
  
  const stats = {
    total: filteredLogs.length,
    uniqueNumbers,
    accepted: filteredLogs.filter(l => l.outcome === "accepted" || l.outcome === "accepted-sms-failed").length,
    declined: filteredLogs.filter(l => l.outcome === "declined" || l.outcome === "declined-link-sent").length,
    dnc: filteredLogs.filter(l => l.outcome === "do-not-call").length,
    callback: filteredLogs.filter(l => l.outcome === "callback-scheduled").length,
    abandoned: filteredLogs.filter(l => l.outcome === "abandoned").length,
    voicemail: filteredLogs.filter(l => l.outcome === "abandoned" && l.answeringMachineDetection?.toLowerCase().includes("machine")).length,
    pickedUpNoOption: filteredLogs.filter(l => l.outcome === "abandoned" && !l.answeringMachineDetection?.toLowerCase().includes("machine")).length,
    noAnswer: filteredLogs.filter(l => l.outcome === "no-answer" || l.status === "no-answer").length,
    inProgress: filteredLogs.filter(l => l.status === "initiated" || l.status === "ringing" || l.status === "in-progress").length,
  };

  const exportToCSV = () => {
    const headers = ["Phone Number", "Timezone", "Campaign", "Option Chosen", "Outcome", "Callback Date", "Callback Status", "Duration (sec)", "Status", "Date/Time"];
    const rows = filteredLogs.map(log => [
      log.phoneNumber,
      getContactTimezone(log.phoneNumber),
      getCampaignName(log.campaignId),
      getOutcomeLabel(log.outcome),
      log.outcome || "N/A",
      log.callbackScheduledFor ? new Date(log.callbackScheduledFor).toLocaleDateString() : "N/A",
      log.outcome === "callback-scheduled" ? (log.callbackCompleted ? "Called Back" : "Pending") : "N/A",
      log.duration ? log.duration.toString() : "0",
      log.status,
      new Date(log.startedAt).toLocaleString(),
    ]);

    const csv = [headers.join(","), ...rows.map(r => r.map(v => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `call-report-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const syncStaleMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/call-logs/sync-stale"),
    onSuccess: async (res: any) => {
      const data = await res.json();
      await queryClient.invalidateQueries({ queryKey: ["/api/call-logs"] });
      toast({ title: "Sync complete", description: data.message });
    },
    onError: () => {
      toast({ title: "Sync failed", description: "Could not sync with Twilio.", variant: "destructive" });
    },
  });

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold">Complete Call Report</h1>
            <p className="text-sm text-muted-foreground">
              Detailed breakdown of who chose what options
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => syncStaleMutation.mutate()}
              disabled={syncStaleMutation.isPending}
              data-testid="button-sync-stale-calls"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${syncStaleMutation.isPending ? "animate-spin" : ""}`} />
              {syncStaleMutation.isPending ? "Syncing..." : "Sync Stale Calls"}
            </Button>
            <Button variant="outline" onClick={exportToCSV} data-testid="button-export-report">
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-[220px] justify-start text-left font-normal" data-testid="button-date-filter">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {getDatePresetLabel(datePreset)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <div className="p-2 space-y-1 border-b">
                  <Button
                    variant={datePreset === "all" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => { setDatePreset("all"); setCustomDate(undefined); }}
                    data-testid="button-date-all"
                  >
                    All dates
                  </Button>
                  <Button
                    variant={datePreset === "today" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("today")}
                    data-testid="button-date-today"
                  >
                    Today
                  </Button>
                  <Button
                    variant={datePreset === "yesterday" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("yesterday")}
                    data-testid="button-date-yesterday"
                  >
                    Yesterday
                  </Button>
                  <Button
                    variant={datePreset === "this-week" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("this-week")}
                    data-testid="button-date-week"
                  >
                    This Week
                  </Button>
                  <Button
                    variant={datePreset === "this-month" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("this-month")}
                    data-testid="button-date-month"
                  >
                    This Month
                  </Button>
                  <Button
                    variant={datePreset === "this-quarter" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("this-quarter")}
                    data-testid="button-date-quarter"
                  >
                    This Quarter (FY)
                  </Button>
                  <Button
                    variant={datePreset === "this-fy" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("this-fy")}
                    data-testid="button-date-fy"
                  >
                    This Financial Year
                  </Button>
                  <Button
                    variant={datePreset === "custom-range" ? "secondary" : "ghost"}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setDatePreset("custom-range")}
                    data-testid="button-date-custom-range"
                  >
                    Custom Range...
                  </Button>
                </div>
                {datePreset === "custom-range" ? (
                  <div className="p-3 space-y-3">
                    <div className="flex gap-2 items-center">
                      <div className="flex-1">
                        <p className="text-xs text-muted-foreground mb-1">Start Date</p>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full justify-start" data-testid="button-start-date">
                              <CalendarIcon className="mr-2 h-3 w-3" />
                              {customStartDate ? format(customStartDate, "MMM d, yyyy") : "Select"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={customStartDate}
                              onSelect={setCustomStartDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      <span className="text-muted-foreground mt-4">to</span>
                      <div className="flex-1">
                        <p className="text-xs text-muted-foreground mb-1">End Date</p>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full justify-start" data-testid="button-end-date">
                              <CalendarIcon className="mr-2 h-3 w-3" />
                              {customEndDate ? format(customEndDate, "MMM d, yyyy") : "Select"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={customEndDate}
                              onSelect={setCustomEndDate}
                              disabled={(date) => customStartDate ? date < customStartDate : false}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="p-2 border-b">
                      <p className="text-xs text-muted-foreground mb-2">Or pick a specific date:</p>
                    </div>
                    <Calendar
                      mode="single"
                      selected={customDate}
                      onSelect={(date) => {
                        setCustomDate(date);
                        if (date) setDatePreset("custom");
                      }}
                      initialFocus
                    />
                  </>
                )}
              </PopoverContent>
            </Popover>
            <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
              <SelectTrigger className="w-[200px]" data-testid="select-campaign-filter">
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
          <Select value={outcomeFilter} onValueChange={setOutcomeFilter}>
            <SelectTrigger className="w-[200px]" data-testid="select-outcome-filter">
              <SelectValue placeholder="All outcomes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All outcomes</SelectItem>
              <SelectItem value="accepted">Accepted (Option 1)</SelectItem>
              <SelectItem value="declined">Declined (Option 2)</SelectItem>
              <SelectItem value="dnc">Do Not Call (Option 3)</SelectItem>
              <SelectItem value="callback">Callback Scheduled (Option 4)</SelectItem>
              <SelectItem value="abandoned">No Action - Disconnected</SelectItem>
              <SelectItem value="no-answer">No Answer</SelectItem>
              <SelectItem value="in-progress">In Progress</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-4 grid-cols-2 md:grid-cols-5 lg:grid-cols-9">
          <Card>
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-muted-foreground">Total Calls</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total}</div>
            </CardContent>
          </Card>
          <Card className="border-blue-200 dark:border-blue-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-blue-600">Unique Numbers</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{stats.uniqueNumbers}</div>
            </CardContent>
          </Card>
          <Card className="border-green-200 dark:border-green-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-green-600">Accepted</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{stats.accepted}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-muted-foreground">Declined</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.declined}</div>
            </CardContent>
          </Card>
          <Card className="border-red-200 dark:border-red-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-red-600">DNC</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{stats.dnc}</div>
            </CardContent>
          </Card>
          <Card className="border-cyan-200 dark:border-cyan-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-cyan-600">Callback</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-cyan-600">{stats.callback}</div>
            </CardContent>
          </Card>
          <Card className="border-purple-200 dark:border-purple-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-purple-600">Voicemail</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">{stats.voicemail}</div>
              <p className="text-xs text-muted-foreground mt-1">Tracked from Apr 14, 2026</p>
            </CardContent>
          </Card>
          <Card className="border-orange-200 dark:border-orange-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-orange-600">No Action - Disconnected</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{stats.pickedUpNoOption}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-muted-foreground">No Answer</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.noAnswer}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Call Details</CardTitle>
            <CardDescription>
              {filteredLogs.length} calls matching your filters
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded bg-muted" />
                ))}
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <PhoneOff className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-sm text-muted-foreground">No calls matching your filters</p>
              </div>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Phone Number</TableHead>
                      <TableHead>Timezone</TableHead>
                      <TableHead>Campaign</TableHead>
                      <TableHead>Option Chosen</TableHead>
                      <TableHead>Callback Date</TableHead>
                      <TableHead>Callback Status</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date/Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.slice(0, 100).map((log) => (
                      <TableRow key={log.id} data-testid={`call-row-${log.id}`}>
                        <TableCell className="font-mono">{log.phoneNumber}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {getContactTimezone(log.phoneNumber)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">{getCampaignName(log.campaignId)}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getOutcomeBadge(log.outcome)}
                            <span className="text-xs text-muted-foreground">
                              {getOutcomeLabel(log.outcome)}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {log.outcome === "callback-scheduled" && log.callbackScheduledFor ? (
                            <span className="font-medium">
                              {new Date(log.callbackScheduledFor).toLocaleDateString()}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {log.outcome === "callback-scheduled" ? (
                            log.callbackCompleted ? (
                              <Badge className="bg-green-500 text-white">Called Back</Badge>
                            ) : new Date(log.callbackScheduledFor || "") <= new Date() ? (
                              <Badge variant="destructive">Pending</Badge>
                            ) : (
                              <Badge variant="outline">Scheduled</Badge>
                            )
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {log.duration ? (
                            <span className="font-mono">
                              {Math.floor(log.duration / 60)}:{(log.duration % 60).toString().padStart(2, '0')}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={log.status === "completed" ? "secondary" : log.status === "initiated" ? "default" : "outline"}
                          >
                            {log.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(log.startedAt).toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {filteredLogs.length > 100 && (
                  <div className="p-4 text-center text-sm text-muted-foreground border-t">
                    Showing first 100 of {filteredLogs.length} calls. Export CSV for full report.
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
