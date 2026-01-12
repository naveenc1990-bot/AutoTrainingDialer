import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { TrainingBooking } from "@shared/schema";
import { CalendarCheck, Clock, Users, Phone, RefreshCw, Bell, CheckCircle, XCircle, CalendarClock } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

// Format date in UTC (as stored from scheduler - no timezone conversion)
// The scheduler sends time in the customer's intended timezone but as UTC
function formatBookingDateTime(date: Date | string, formatStr: "date" | "time"): string {
  const d = new Date(date);
  
  if (formatStr === "date") {
    return d.toLocaleDateString("en-US", { 
      timeZone: "UTC", 
      month: "short", 
      day: "numeric", 
      year: "numeric" 
    });
  } else {
    return d.toLocaleTimeString("en-US", { 
      timeZone: "UTC", 
      hour: "numeric", 
      minute: "2-digit", 
      hour12: true 
    });
  }
}

export default function TrainingBookings() {
  const { toast } = useToast();
  
  const { data: bookings = [], isLoading, refetch } = useQuery<TrainingBooking[]>({
    queryKey: ["/api/training-bookings"],
    refetchInterval: 30000,
  });

  const { data: pendingReminders } = useQuery<{
    pending24h: number;
    pending1h: number;
    bookings24h: TrainingBooking[];
    bookings1h: TrainingBooking[];
  }>({
    queryKey: ["/api/training-bookings/pending-reminders"],
    refetchInterval: 60000,
  });

  const processRemindersMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/training-bookings/process-reminders");
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Reminders Processed",
        description: `24h: ${data.success24h} sent, ${data.failed24h} failed. 1h: ${data.success1h} sent, ${data.failed1h} failed.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/training-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/training-bookings/pending-reminders"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to process reminders",
        variant: "destructive",
      });
    },
  });

  const testReminderMutation = useMutation({
    mutationFn: async (bookingId: string) => {
      const response = await apiRequest("POST", `/api/training-bookings/${bookingId}/test-reminder`);
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Test Call Initiated",
        description: data.message || "Reminder call started successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/training-bookings"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to start test reminder call",
        variant: "destructive",
      });
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "booked":
        return <Badge className="bg-green-500 text-white">Booked</Badge>;
      case "cancelled":
        return <Badge variant="destructive">Cancelled</Badge>;
      case "reschedule_requested":
        return <Badge className="bg-orange-500 text-white">Reschedule</Badge>;
      case "completed":
        return <Badge variant="secondary">Completed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getReminderStatus = (booking: TrainingBooking) => {
    const now = new Date();
    const startAt = new Date(booking.startAt);
    const hoursUntil = (startAt.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (booking.reminder1hSentAt) {
      return <Badge variant="secondary" className="text-xs">1h Sent</Badge>;
    } else if (booking.reminder24hSentAt) {
      return <Badge variant="secondary" className="text-xs">24h Sent</Badge>;
    } else if (hoursUntil <= 1) {
      return <Badge className="bg-red-500 text-white text-xs">1h Due</Badge>;
    } else if (hoursUntil <= 24) {
      return <Badge className="bg-orange-500 text-white text-xs">24h Due</Badge>;
    } else {
      return <Badge variant="outline" className="text-xs">Pending</Badge>;
    }
  };

  const stats = {
    total: bookings.length,
    booked: bookings.filter(b => b.status === "booked").length,
    cancelled: bookings.filter(b => b.status === "cancelled").length,
    reschedule: bookings.filter(b => b.status === "reschedule_requested").length,
    reminders24hPending: pendingReminders?.pending24h || 0,
    reminders1hPending: pendingReminders?.pending1h || 0,
  };

  const upcomingBookings = bookings
    .filter(b => b.status === "booked" && new Date(b.startAt) > new Date())
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Training Bookings</h1>
            <p className="text-sm text-muted-foreground">
              Track bookings from the event scheduler and manage reminders
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => refetch()} data-testid="button-refresh-bookings">
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            <Button 
              onClick={() => processRemindersMutation.mutate()} 
              disabled={processRemindersMutation.isPending}
              data-testid="button-process-reminders"
            >
              <Bell className="mr-2 h-4 w-4" />
              {processRemindersMutation.isPending ? "Processing..." : "Process Reminders"}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-6">
          <Card>
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-muted-foreground">Total Bookings</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total}</div>
            </CardContent>
          </Card>
          <Card className="border-green-200 dark:border-green-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-green-600">Active</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{stats.booked}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-muted-foreground">Cancelled</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.cancelled}</div>
            </CardContent>
          </Card>
          <Card className="border-orange-200 dark:border-orange-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-orange-600">Reschedule</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{stats.reschedule}</div>
            </CardContent>
          </Card>
          <Card className="border-blue-200 dark:border-blue-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-blue-600">24h Reminders</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{stats.reminders24hPending}</div>
            </CardContent>
          </Card>
          <Card className="border-purple-200 dark:border-purple-800">
            <CardHeader className="space-y-0 pb-2">
              <p className="text-xs font-medium text-purple-600">1h Reminders</p>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">{stats.reminders1hPending}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">All Bookings</CardTitle>
            <CardDescription>
              {bookings.length} total bookings from the event scheduler
            </CardDescription>
          </CardHeader>
          <CardContent>
            {bookings.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <CalendarCheck className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No bookings yet</p>
                <p className="text-sm">Bookings from the event scheduler will appear here</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Date & Time</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reminder</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bookings.map((booking) => (
                    <TableRow key={booking.id} data-testid={`row-booking-${booking.id}`}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{booking.customerName}</div>
                          <div className="text-xs text-muted-foreground">{booking.customerEmail}</div>
                        </div>
                      </TableCell>
                      <TableCell>{booking.phoneNumber}</TableCell>
                      <TableCell>{booking.company || "-"}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{booking.sessionType}</Badge>
                      </TableCell>
                      <TableCell>
                        <div>
                          <div>{formatBookingDateTime(booking.startAt, "date")}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatBookingDateTime(booking.startAt, "time")} {booking.timezone}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{getStatusBadge(booking.status)}</TableCell>
                      <TableCell>{getReminderStatus(booking)}</TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => testReminderMutation.mutate(booking.id)}
                          disabled={testReminderMutation.isPending || booking.status !== "booked"}
                          data-testid={`button-test-reminder-${booking.id}`}
                        >
                          <Phone className="h-3 w-3 mr-1" />
                          Test Call
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
