import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, Phone, Mail, Calendar } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

export default function Settings() {
  const { data: config } = useQuery<{ twilioConfigured: boolean; emailConfigured: boolean }>({
    queryKey: ["/api/config"],
  });

  const twilioConfigured = config?.twilioConfigured ?? false;
  const emailConfigured = config?.emailConfigured ?? false;

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-4xl space-y-8 p-8">
        <div>
          <h1 className="text-2xl font-semibold">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure integrations and system preferences
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">Integrations</CardTitle>
            <CardDescription>Connected services and API configurations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-4 rounded-md border p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Phone className="h-5 w-5 text-primary" />
              </div>
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="font-medium">Twilio Voice & SMS</h3>
                  {twilioConfigured ? (
                    <Badge variant="default" className="bg-chart-2 text-white">
                      <CheckCircle className="mr-1 h-3 w-3" />
                      Connected
                    </Badge>
                  ) : (
                    <Badge variant="destructive">Not Configured</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  Voice calling and SMS messaging service
                </p>
                {twilioConfigured && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Account configured with credentials from environment
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-md border p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                <Mail className="h-5 w-5 text-muted-foreground" />
              </div>
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="font-medium">Email Service</h3>
                  {emailConfigured ? (
                    <Badge variant="default" className="bg-chart-2 text-white">
                      <CheckCircle className="mr-1 h-3 w-3" />
                      Connected
                    </Badge>
                  ) : (
                    <Badge variant="outline">Optional</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  Send confirmation emails to scheduled appointments
                </p>
                {emailConfigured && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Email service configured and ready
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-md border p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                <Calendar className="h-5 w-5 text-muted-foreground" />
              </div>
              <div className="flex-1">
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="font-medium">Calendar Integration</h3>
                  <Badge variant="outline">Coming Soon</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Sync with Google Calendar or Outlook
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">IVR Configuration</CardTitle>
            <CardDescription>Default IVR menu settings</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div>
                <h4 className="mb-2 text-sm font-medium">Default Greeting</h4>
                <p className="rounded-md border bg-muted/50 p-3 font-mono text-sm">
                  Hello, do you need training? Press 1 for Yes, Press 2 for No.
                </p>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-medium">Date Selection Prompt</h4>
                <p className="rounded-md border bg-muted/50 p-3 font-mono text-sm">
                  Please select your preferred date. Press 1 for Monday, Press 2 for Tuesday...
                </p>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-medium">Confirmation Message</h4>
                <p className="rounded-md border bg-muted/50 p-3 font-mono text-sm">
                  Great! Your training session has been scheduled. You will receive a confirmation via SMS and email.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-medium">System Information</CardTitle>
            <CardDescription>Application version and status</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Version</span>
                <span className="font-medium">1.0.0</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Environment</span>
                <span className="font-medium">Development</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge variant="default" className="bg-chart-2 text-white">
                  <CheckCircle className="mr-1 h-3 w-3" />
                  Operational
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
