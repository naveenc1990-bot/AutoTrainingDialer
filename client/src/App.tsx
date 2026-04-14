import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import Dashboard from "@/pages/dashboard";
import Campaigns from "@/pages/campaigns";
import Contacts from "@/pages/contacts";
import CallLogs from "@/pages/call-logs";
import Availability from "@/pages/availability";
import Reports from "@/pages/reports";
import CallReport from "@/pages/call-report";
import LiveDashboard from "@/pages/live-dashboard";
import TrainingBookings from "@/pages/training-bookings";
import PhlyReport from "@/pages/phly-report";
import CallbackReport from "@/pages/callback-report";
import AlternateNumberReport from "@/pages/alternate-number-report";
import Settings from "@/pages/settings";
import Presentation from "@/pages/presentation";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/campaigns" component={Campaigns} />
      <Route path="/contacts" component={Contacts} />
      <Route path="/call-logs" component={CallLogs} />
      <Route path="/availability" component={Availability} />
      <Route path="/reports" component={Reports} />
      <Route path="/call-report" component={CallReport} />
      <Route path="/live" component={LiveDashboard} />
      <Route path="/training-bookings" component={TrainingBookings} />
      <Route path="/phly-report" component={PhlyReport} />
      <Route path="/callback-report" component={CallbackReport} />
      <Route path="/alternate-numbers" component={AlternateNumberReport} />
      <Route path="/settings" component={Settings} />
      <Route path="/presentation" component={Presentation} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SidebarProvider style={style as React.CSSProperties}>
          <div className="flex h-screen w-full">
            <AppSidebar />
            <div className="flex flex-1 flex-col">
              <header className="flex items-center justify-between gap-4 border-b p-4">
                <SidebarTrigger data-testid="button-sidebar-toggle" />
                <ThemeToggle />
              </header>
              <main className="flex-1 overflow-auto">
                <Router />
              </main>
            </div>
          </div>
        </SidebarProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
