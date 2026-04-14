import { Home, Phone, Users, Calendar, BarChart3, Settings, PhoneCall, Activity, FileText, Presentation, CalendarCheck, DollarSign, PhoneForwarded, PhoneMissed } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Link, useLocation } from "wouter";

const menuItems = [
  {
    title: "Dashboard",
    url: "/",
    icon: Home,
  },
  {
    title: "Live Dialing",
    url: "/live",
    icon: Activity,
  },
  {
    title: "Campaigns",
    url: "/campaigns",
    icon: PhoneCall,
  },
  {
    title: "Phone Numbers",
    url: "/contacts",
    icon: Users,
  },
  {
    title: "Call Logs",
    url: "/call-logs",
    icon: Phone,
  },
  {
    title: "Call Report",
    url: "/call-report",
    icon: FileText,
  },
  {
    title: "Availability",
    url: "/availability",
    icon: Calendar,
  },
  {
    title: "Reports",
    url: "/reports",
    icon: BarChart3,
  },
  {
    title: "Training Bookings",
    url: "/training-bookings",
    icon: CalendarCheck,
  },
  {
    title: "PHLY Report",
    url: "/phly-report",
    icon: DollarSign,
  },
  {
    title: "Callback Report",
    url: "/callback-report",
    icon: PhoneForwarded,
  },
  {
    title: "Alternate Numbers",
    url: "/alternate-numbers",
    icon: PhoneMissed,
  },
  {
    title: "Presentation",
    url: "/presentation",
    icon: Presentation,
  },
];

export function AppSidebar() {
  const [location] = useLocation();

  return (
    <Sidebar>
      <SidebarHeader className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary">
            <PhoneCall className="h-6 w-6 text-primary-foreground" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">IVR Dialer</h2>
            <p className="text-xs text-muted-foreground">Training Scheduler</p>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={location === item.url} data-testid={`link-${item.title.toLowerCase().replace(" ", "-")}`}>
                    <Link href={item.url}>
                      <item.icon className="h-5 w-5" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={location === "/settings"} data-testid="link-settings">
              <Link href="/settings">
                <Settings className="h-5 w-5" />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
