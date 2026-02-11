import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CallLog, Campaign } from "@shared/schema";
import { Download, Phone, PhoneForwarded, Package, DollarSign, Clock, CalendarIcon, Car } from "lucide-react";
import { useState, useMemo } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subDays } from "date-fns";

type DateRangePreset = "all" | "today" | "yesterday" | "this-week" | "this-month" | "custom" | "custom-range";

const COST_PER_MINUTE_USA = 0.014;
const COST_PER_MINUTE_TRANSFER = 0.03;

function calculateCallCost(duration: number | null, outcome?: string | null): number {
  if (!duration || duration === 0) return 0;
  const minutes = Math.ceil(duration / 60);
  const rate = outcome === "transferred-to-support" ? COST_PER_MINUTE_TRANSFER : COST_PER_MINUTE_USA;
  return minutes * rate;
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function PhlyReport() {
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

  const { data: campaigns = [] } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const { data: callLogs = [] } = useQuery<CallLog[]>({
    queryKey: ["/api/call-logs"],
  });

  const phlyCampaigns = useMemo(() => {
    return campaigns.filter(c => c.type === "phly");
  }, [campaigns]);

  const phlyCampaignIds = useMemo(() => {
    return new Set(phlyCampaigns.map(c => c.id));
  }, [phlyCampaigns]);

  const filteredCalls = useMemo(() => {
    return callLogs.filter(log => {
      if (!phlyCampaignIds.has(log.campaignId)) return false;
      if (dateRange) {
        const callDate = new Date(log.startedAt);
        if (callDate < dateRange.start || callDate > dateRange.end) return false;
      }
      return true;
    });
  }, [callLogs, phlyCampaignIds, dateRange]);

  const stats = useMemo(() => {
    const totalCalls = filteredCalls.length;
    const completedCalls = filteredCalls.filter(c => c.status === "completed").length;
    const rslRequested = filteredCalls.filter(c => c.outcome === "rsl-requested").length;
    const keepForVehicle = filteredCalls.filter(c => c.outcome === "keep-for-future-vehicle").length;
    const transferredToSupport = filteredCalls.filter(c => c.outcome === "transferred-to-support").length;
    const totalDuration = filteredCalls.reduce((sum, c) => sum + (c.duration || 0), 0);
    const totalCost = filteredCalls.reduce((sum, c) => sum + calculateCallCost(c.duration, c.outcome), 0);
    const uniqueNumbers = new Set(filteredCalls.map(c => c.phoneNumber)).size;

    return {
      totalCalls,
      completedCalls,
      rslRequested,
      keepForVehicle,
      transferredToSupport,
      totalDuration,
      totalCost,
      uniqueNumbers,
    };
  }, [filteredCalls]);

  const downloadCSV = () => {
    const headers = ["Date", "Phone Number", "Duration", "Status", "Outcome", "Cost"];
    const rows = filteredCalls.map(log => [
      format(new Date(log.startedAt), "yyyy-MM-dd HH:mm"),
      log.phoneNumber,
      formatDuration(log.duration),
      log.status,
      log.outcome || "-",
      `$${calculateCallCost(log.duration, log.outcome).toFixed(3)}`,
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `phly-cost-report-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getOutcomeBadge = (outcome: string | null) => {
    switch (outcome) {
      case "rsl-requested":
        return <Badge variant="default" data-testid="badge-outcome-rsl">RSL Requested</Badge>;
      case "keep-for-future-vehicle":
        return <Badge variant="secondary" data-testid="badge-outcome-keep">Keep for Vehicle</Badge>;
      case "transferred-to-support":
        return <Badge className="bg-blue-500" data-testid="badge-outcome-transfer">Transferred</Badge>;
      case "no-answer":
        return <Badge variant="secondary" data-testid="badge-outcome-no-answer">No Answer</Badge>;
      case "busy":
        return <Badge variant="secondary" data-testid="badge-outcome-busy">Busy</Badge>;
      case "voicemail":
        return <Badge variant="outline" data-testid="badge-outcome-voicemail">Voicemail</Badge>;
      default:
        return <Badge variant="outline" data-testid="badge-outcome-pending">Pending</Badge>;
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6" data-testid="phly-report-page">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold" data-testid="text-page-title">PHLY Cost Report</h1>
          <p className="text-muted-foreground">Separate billing report for PHLY campaigns</p>
        </div>
        <Button onClick={downloadCSV} data-testid="button-download-csv">
          <Download className="mr-2 h-4 w-4" />
          Export CSV
        </Button>
      </div>

      <div className="flex flex-wrap gap-4 items-center">
        <Select value={datePreset} onValueChange={(value: DateRangePreset) => setDatePreset(value)}>
          <SelectTrigger className="w-[200px]" data-testid="select-date-preset">
            <SelectValue placeholder="Date Range" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Time</SelectItem>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="yesterday">Yesterday</SelectItem>
            <SelectItem value="this-week">This Week</SelectItem>
            <SelectItem value="this-month">This Month</SelectItem>
            <SelectItem value="custom">Custom Date</SelectItem>
            <SelectItem value="custom-range">Custom Range</SelectItem>
          </SelectContent>
        </Select>

        {datePreset === "custom" && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" data-testid="button-custom-date">
                <CalendarIcon className="mr-2 h-4 w-4" />
                {customDate ? format(customDate, "MMM d, yyyy") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar mode="single" selected={customDate} onSelect={setCustomDate} />
            </PopoverContent>
          </Popover>
        )}

        {datePreset === "custom-range" && (
          <>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" data-testid="button-start-date">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {customStartDate ? format(customStartDate, "MMM d") : "Start"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar mode="single" selected={customStartDate} onSelect={setCustomStartDate} />
              </PopoverContent>
            </Popover>
            <span>to</span>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" data-testid="button-end-date">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {customEndDate ? format(customEndDate, "MMM d") : "End"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar mode="single" selected={customEndDate} onSelect={setCustomEndDate} />
              </PopoverContent>
            </Popover>
          </>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 gap-2">
            <CardTitle className="text-sm font-medium">Total Calls</CardTitle>
            <Phone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-total-calls">{stats.totalCalls}</div>
            <p className="text-xs text-muted-foreground">{stats.uniqueNumbers} unique numbers</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 gap-2">
            <CardTitle className="text-sm font-medium">RSL Requested</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-rsl-count">{stats.rslRequested}</div>
            <p className="text-xs text-muted-foreground">Option 1 - Return device</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 gap-2">
            <CardTitle className="text-sm font-medium">Keep for Vehicle</CardTitle>
            <Car className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-keep-count">{stats.keepForVehicle}</div>
            <p className="text-xs text-muted-foreground">Option 2 - Keep device</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 gap-2">
            <CardTitle className="text-sm font-medium">Transferred</CardTitle>
            <PhoneForwarded className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-transfer-count">{stats.transferredToSupport}</div>
            <p className="text-xs text-muted-foreground">Option 3 - Support line</p>
          </CardContent>
        </Card>

        <Card className="bg-primary/10">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 gap-2">
            <CardTitle className="text-sm font-medium">Total Cost</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-total-cost">${stats.totalCost.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">{formatDuration(stats.totalDuration)} total duration</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>PHLY Call Log</CardTitle>
          <CardDescription>All calls from PHLY campaigns with cost breakdown</CardDescription>
        </CardHeader>
        <CardContent>
          {filteredCalls.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground" data-testid="text-no-calls">
              {phlyCampaigns.length === 0 
                ? "No PHLY campaigns found. Create a campaign with type 'phly' to get started."
                : "No calls found for the selected date range."
              }
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date/Time</TableHead>
                  <TableHead>Phone Number</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCalls.map((log) => (
                  <TableRow key={log.id} data-testid={`row-call-${log.id}`}>
                    <TableCell>{format(new Date(log.startedAt), "MMM d, yyyy HH:mm")}</TableCell>
                    <TableCell className="font-mono">{log.phoneNumber}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        {formatDuration(log.duration)}
                      </div>
                    </TableCell>
                    <TableCell>{getOutcomeBadge(log.outcome)}</TableCell>
                    <TableCell className="text-right font-medium">
                      ${calculateCallCost(log.duration, log.outcome).toFixed(3)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cost Breakdown</CardTitle>
          <CardDescription>Billing rates for PHLY campaigns</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="p-4 rounded-lg border">
              <h3 className="font-medium">Standard Calls</h3>
              <p className="text-2xl font-bold text-primary">${COST_PER_MINUTE_USA.toFixed(3)}/min</p>
              <p className="text-sm text-muted-foreground">Outbound calls to US numbers</p>
            </div>
            <div className="p-4 rounded-lg border">
              <h3 className="font-medium">Transferred Calls</h3>
              <p className="text-2xl font-bold text-blue-500">${COST_PER_MINUTE_TRANSFER.toFixed(3)}/min</p>
              <p className="text-sm text-muted-foreground">Calls forwarded to support line</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
