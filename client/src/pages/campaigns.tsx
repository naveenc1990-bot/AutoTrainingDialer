import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Play, Pause, Trash2, Edit2, Phone, Upload, X } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertCampaignSchema, type Campaign, type Contact } from "@shared/schema";
import type { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

const formSchema = insertCampaignSchema.extend({
  name: insertCampaignSchema.shape.name.min(1, "Name is required"),
});

type FormData = z.infer<typeof formSchema>;

export default function Campaigns() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [uploadedPhoneNumbers, setUploadedPhoneNumbers] = useState<Array<{ phoneNumber: string; timezone: string }>>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [campaignToViewContacts, setCampaignToViewContacts] = useState<string | null>(null);
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(new Set());
  const [timezoneDialogOpen, setTimezoneDialogOpen] = useState(false);
  const [campaignForTimezoneFilter, setCampaignForTimezoneFilter] = useState<Campaign | null>(null);
  const [selectedTimezones, setSelectedTimezones] = useState<string[]>(["EST", "CST", "MST", "PST"]);
  const { toast } = useToast();

  const { data: campaigns = [], isLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const { data: contacts = [] } = useQuery<Contact[]>({
    queryKey: ["/api/contacts"],
  });

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      type: "training",
      status: "draft",
      ivrScript: "",
      voicemailMessage: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormData) => {
      return await apiRequest("POST", "/api/campaigns", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      setDialogOpen(false);
      form.reset();
      toast({
        title: "Campaign created",
        description: "Your campaign has been created successfully.",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FormData }) => {
      return await apiRequest("PATCH", `/api/campaigns/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      setEditDialogOpen(false);
      setSelectedCampaign(null);
      form.reset();
      toast({
        title: "Campaign updated",
        description: "Your campaign has been updated successfully.",
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      return await apiRequest("PATCH", `/api/campaigns/${id}/status`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      toast({
        title: "Campaign updated",
        description: "Campaign status has been updated.",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/campaigns/${id}`, undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      toast({
        title: "Campaign deleted",
        description: "Campaign has been removed.",
      });
    },
  });

  const bulkCallMutation = useMutation({
    mutationFn: async ({ campaignId, selectedTimezones }: { campaignId: string; selectedTimezones: string[] }) => {
      const res = await apiRequest("POST", `/api/campaigns/${campaignId}/bulk-call`, { selectedTimezones });
      return await res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/call-logs"] });
      setTimezoneDialogOpen(false);
      setCampaignForTimezoneFilter(null);
      setSelectedTimezones(["EST", "CST", "MST", "PST"]);
      toast({
        title: "Bulk calls initiated",
        description: `Started ${data.successCount} calls out of ${data.totalContacts} contacts.`,
      });
    },
    onError: () => {
      toast({
        title: "Bulk call failed",
        description: "Failed to initiate bulk calls. Check campaign contacts.",
        variant: "destructive",
      });
    },
  });

  const bulkUploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCampaign || uploadedPhoneNumbers.length === 0) return null;
      const res = await apiRequest("POST", `/api/campaigns/${selectedCampaign.id}/bulk-contacts`, { contactsWithTimezone: uploadedPhoneNumbers });
      return await res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      setUploadDialogOpen(false);
      setUploadedPhoneNumbers([]);
      setSelectedCampaign(null);
      toast({
        title: "Contacts uploaded",
        description: `${data?.count || 0} phone numbers added to campaign.`,
      });
    },
    onError: () => {
      toast({
        title: "Upload failed",
        description: "Failed to upload phone numbers.",
        variant: "destructive",
      });
    },
  });

  const initiateCallMutation = useMutation({
    mutationFn: async ({ campaignId, contactId, phoneNumber }: { campaignId: string; contactId: string; phoneNumber: string }) => {
      return await apiRequest("POST", "/api/calls/initiate", { campaignId, contactId, phoneNumber });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/call-logs"] });
      setSelectedCampaign(null);
      toast({
        title: "Call initiated",
        description: "The call has been started successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Call failed",
        description: "Failed to initiate the call. Check your Twilio configuration.",
        variant: "destructive",
      });
    },
  });

  const deleteContactMutation = useMutation({
    mutationFn: async (contactId: string) => {
      return await apiRequest("DELETE", `/api/contacts/${contactId}`, undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      toast({
        title: "Contact deleted",
        description: "The phone number has been removed.",
      });
    },
    onError: () => {
      toast({
        title: "Delete failed",
        description: "Failed to delete the contact.",
        variant: "destructive",
      });
    },
  });

  const bulkDeleteContactsMutation = useMutation({
    mutationFn: async (contactIds: string[]) => {
      const results = await Promise.all(
        contactIds.map(id => apiRequest("DELETE", `/api/contacts/${id}`, undefined))
      );
      return results;
    },
    onSuccess: (_, contactIds) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      setSelectedContactIds(new Set());
      toast({
        title: "Contacts deleted",
        description: `${contactIds.length} phone numbers have been removed.`,
      });
    },
    onError: () => {
      toast({
        title: "Delete failed",
        description: "Failed to delete some contacts.",
        variant: "destructive",
      });
    },
  });

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const normalizePhoneNumber = (phone: string): string => {
      // Remove all spaces, dashes, parentheses
      let cleaned = phone.replace(/[\s\-()]/g, "");
      
      // If it starts with +, check if it's missing the country code
      if (cleaned.startsWith("+")) {
        // If it's + followed by 10 digits (missing country code), add +1 for US
        if (cleaned.match(/^\+\d{10}$/)) {
          cleaned = "+1" + cleaned.substring(1);
        }
      } else {
        // If it doesn't start with +, assume US number and add +1
        cleaned = "+1" + cleaned;
      }
      
      return cleaned;
    };

    // Parse phone numbers with optional timezone
    // Format: "+1 408 675 0586,EST" or "+1 408 675 0586" (defaults to EST)
    const phoneNumbersWithTimezone = text
      .split(/\n/)
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .map(line => {
        // Check if line contains timezone after comma
        const parts = line.split(/[,|]/).map(p => p.trim());
        let phoneNumber = parts[0];
        let timezone = parts[1]?.toUpperCase() || "EST"; // Default to EST
        
        // Validate timezone
        const validTimezones = ["EST", "CST", "MST", "PST", "UTC"];
        if (!validTimezones.includes(timezone)) {
          timezone = "EST"; // Default to EST if invalid
        }
        
        return { phoneNumber, timezone };
      })
      .filter(item => /^[+]?[\d\s\-()]+$/.test(item.phoneNumber))
      .map(item => ({
        ...item,
        phoneNumber: normalizePhoneNumber(item.phoneNumber)
      }));

    if (phoneNumbersWithTimezone.length === 0) {
      toast({
        title: "Invalid file",
        description: "No valid phone numbers found in file.",
        variant: "destructive",
      });
      return;
    }

    setUploadedPhoneNumbers(phoneNumbersWithTimezone);
    toast({
      title: "File loaded",
      description: `Found ${phoneNumbersWithTimezone.length} phone numbers with timezones.`,
    });
  };

  const onSubmit = (data: FormData) => {
    if (selectedCampaign) {
      updateMutation.mutate({ id: selectedCampaign.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (campaign: Campaign) => {
    setSelectedCampaign(campaign);
    form.reset({
      name: campaign.name,
      description: campaign.description || "",
      type: campaign.type || "training",
      status: campaign.status,
      ivrScript: campaign.ivrScript || "",
      voicemailMessage: campaign.voicemailMessage || "",
    });
    setEditDialogOpen(true);
  };

  const handleCloseEditDialog = () => {
    setEditDialogOpen(false);
    setSelectedCampaign(null);
    form.reset();
  };

  const handleStatusToggle = (campaign: Campaign) => {
    const newStatus = campaign.status === "active" ? "paused" : "active";
    updateStatusMutation.mutate({ id: campaign.id, status: newStatus });
  };

  const handleStartBulkCall = (campaign: Campaign) => {
    if (campaign.status === "paused") {
      toast({
        title: "Campaign paused",
        description: "Cannot start calls while campaign is paused. Click Start to activate first.",
        variant: "destructive",
      });
      return;
    }
    setCampaignForTimezoneFilter(campaign);
    setTimezoneDialogOpen(true);
  };

  const handleConfirmBulkCall = () => {
    if (!campaignForTimezoneFilter) return;
    if (selectedTimezones.length === 0) {
      toast({
        title: "No timezones selected",
        description: "Please select at least one timezone to dial.",
        variant: "destructive",
      });
      return;
    }
    bulkCallMutation.mutate({ 
      campaignId: campaignForTimezoneFilter.id, 
      selectedTimezones 
    });
  };

  const toggleTimezone = (tz: string) => {
    setSelectedTimezones(prev => 
      prev.includes(tz) 
        ? prev.filter(t => t !== tz)
        : [...prev, tz]
    );
  };

  const getTimezoneContactCounts = (campaignId: string) => {
    const campaignContacts = contacts.filter(c => c.campaignId === campaignId);
    return {
      EST: campaignContacts.filter(c => (c.timezone || "EST") === "EST").length,
      CST: campaignContacts.filter(c => c.timezone === "CST").length,
      MST: campaignContacts.filter(c => c.timezone === "MST").length,
      PST: campaignContacts.filter(c => c.timezone === "PST").length,
    };
  };

  const handleCallIndividual = (campaign: Campaign) => {
    setSelectedCampaign(campaign);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Campaigns</h1>
            <p className="text-sm text-muted-foreground">
              Manage your IVR dialing campaigns
            </p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-create-campaign">
                <Plus className="mr-2 h-4 w-4" />
                Create Campaign
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Create New Campaign</DialogTitle>
                <DialogDescription>
                  Set up a new IVR dialing campaign for your training scheduler
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Campaign Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Q1 Training Outreach" {...field} data-testid="input-campaign-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Describe the purpose of this campaign..."
                            className="resize-none"
                            rows={3}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-campaign-description"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Campaign Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-campaign-type">
                              <SelectValue placeholder="Select campaign type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="training">Training Invitation</SelectItem>
                            <SelectItem value="device_recovery">Device Recovery</SelectItem>
                            <SelectItem value="sales">Sales & Demo</SelectItem>
                            <SelectItem value="phly">PHLY</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="ivrScript"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>IVR Script (Optional)</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Custom greeting message..."
                            className="resize-none font-mono text-sm"
                            rows={4}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-campaign-script"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="voicemailMessage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Voicemail Message (Optional)</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Message to leave when voicemail is detected..."
                            className="resize-none font-mono text-sm"
                            rows={3}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-voicemail-message"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex justify-end gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDialogOpen(false)}
                      data-testid="button-cancel"
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-campaign">
                      {createMutation.isPending ? "Creating..." : "Create Campaign"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>

          <Dialog open={editDialogOpen} onOpenChange={handleCloseEditDialog}>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Edit Campaign</DialogTitle>
                <DialogDescription>
                  Update your IVR dialing campaign settings
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Campaign Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Q1 Training Outreach" {...field} data-testid="input-edit-campaign-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Describe the purpose of this campaign..."
                            className="resize-none"
                            rows={3}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-edit-campaign-description"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="ivrScript"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>IVR Script</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Custom greeting message..."
                            className="resize-none font-mono text-sm"
                            rows={4}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-edit-campaign-script"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="voicemailMessage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Voicemail Message</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Message to leave when voicemail is detected..."
                            className="resize-none font-mono text-sm"
                            rows={3}
                            {...field}
                            value={field.value || ""}
                            data-testid="input-edit-voicemail-message"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex justify-end gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCloseEditDialog}
                      data-testid="button-cancel-edit"
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={updateMutation.isPending} data-testid="button-submit-edit-campaign">
                      {updateMutation.isPending ? "Updating..." : "Update Campaign"}
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>

          <Dialog open={uploadDialogOpen} onOpenChange={setUploadDialogOpen}>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Upload Phone Numbers</DialogTitle>
                <DialogDescription>
                  Upload Excel/CSV file: Column A = Phone Number, Column B = Timezone (EST/CST/MST/PST)
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-6">
                <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 dark:border-yellow-900 dark:bg-yellow-950">
                  <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">⚠️ Important: File must be saved as CSV format</p>
                  <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-1">1. Create Excel file with Column A = Phone Number, Column B = Timezone</p>
                  <p className="text-xs text-yellow-700 dark:text-yellow-300">2. Save as CSV format (File → Save As → CSV format)</p>
                  <p className="text-xs text-yellow-700 dark:text-yellow-300">3. Then upload the CSV file here</p>
                </div>

                <div className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:bg-muted/50" onClick={() => document.getElementById("file-input")?.click()}>
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                  <p className="font-medium">Click to upload or drag and drop</p>
                  <p className="text-sm text-muted-foreground">CSV file with phone numbers and timezones</p>
                  <p className="text-xs text-muted-foreground mt-2">Example: +1 408 675 0586,EST</p>
                  <input
                    id="file-input"
                    type="file"
                    className="hidden"
                    accept=".csv,.txt,.xlsx,.xls"
                    onChange={handleFileUpload}
                    data-testid="input-file-upload"
                  />
                </div>

                {uploadedPhoneNumbers.length > 0 && (
                  <div>
                    <p className="font-medium mb-3">{uploadedPhoneNumbers.length} phone numbers found</p>
                    <div className="max-h-48 overflow-y-auto space-y-1 p-3 bg-muted rounded text-sm font-mono">
                      {uploadedPhoneNumbers.slice(0, 10).map((item, idx) => (
                        <div key={idx}>{item.phoneNumber} <span className="text-muted-foreground">({item.timezone})</span></div>
                      ))}
                      {uploadedPhoneNumbers.length > 10 && (
                        <div className="text-muted-foreground">+ {uploadedPhoneNumbers.length - 10} more</div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setUploadedPhoneNumbers([])}
                    disabled={uploadedPhoneNumbers.length === 0}
                    data-testid="button-clear-upload"
                  >
                    Clear
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setUploadDialogOpen(false); setUploadedPhoneNumbers([]); }}
                    data-testid="button-cancel-upload"
                  >
                    Cancel
                  </Button>
                  <Button 
                    onClick={() => bulkUploadMutation.mutate()} 
                    disabled={bulkUploadMutation.isPending || uploadedPhoneNumbers.length === 0}
                    data-testid="button-submit-upload"
                  >
                    {bulkUploadMutation.isPending ? "Uploading..." : "Upload Numbers"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <div className="h-6 w-48 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="h-4 w-full animate-pulse rounded bg-muted" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <Plus className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="mb-2 text-lg font-medium">No campaigns yet</h3>
              <p className="mb-6 text-sm text-muted-foreground">
                Create your first campaign to start dialing
              </p>
              <Button onClick={() => setDialogOpen(true)} data-testid="button-create-first-campaign">
                <Plus className="mr-2 h-4 w-4" />
                Create Your First Campaign
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((campaign) => (
              <Card key={campaign.id} data-testid={`campaign-card-${campaign.id}`}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <CardTitle className="text-lg">{campaign.name}</CardTitle>
                      <CardDescription className="mt-1">
                        {campaign.description || "No description"}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={
                        campaign.status === "active"
                          ? "default"
                          : campaign.status === "paused"
                          ? "secondary"
                          : "outline"
                      }
                      data-testid={`status-${campaign.id}`}
                    >
                      {campaign.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStatusToggle(campaign)}
                      disabled={updateStatusMutation.isPending}
                      className="flex-1"
                      data-testid={`button-toggle-${campaign.id}`}
                    >
                      {campaign.status === "active" ? (
                        <>
                          <Pause className="mr-2 h-4 w-4" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="mr-2 h-4 w-4" />
                          Start
                        </>
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setSelectedCampaign(campaign); setUploadDialogOpen(true); }}
                      className="flex-1"
                      data-testid={`button-upload-${campaign.id}`}
                    >
                      <Upload className="mr-2 h-4 w-4" />
                      Upload
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStartBulkCall(campaign)}
                      disabled={bulkCallMutation.isPending || campaign.status === "paused"}
                      className="flex-1"
                      data-testid={`button-start-calls-${campaign.id}`}
                    >
                      <Phone className="mr-2 h-4 w-4" />
                      {bulkCallMutation.isPending ? "Calling..." : "Start Calls"}
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCampaignToViewContacts(campaignToViewContacts === campaign.id ? null : campaign.id)}
                      className="flex-1"
                      data-testid={`button-view-contacts-${campaign.id}`}
                    >
                      View Numbers
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleCallIndividual(campaign)}
                      data-testid={`button-call-individual-${campaign.id}`}
                      title="Call individual contact"
                    >
                      <Phone className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleEdit(campaign)}
                      data-testid={`button-edit-${campaign.id}`}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      disabled={deleteMutation.isPending}
                      onClick={() => {
                        if (confirm("Are you sure you want to delete this campaign?")) {
                          deleteMutation.mutate(campaign.id);
                        }
                      }}
                      data-testid={`button-delete-${campaign.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
                {campaignToViewContacts === campaign.id && (() => {
                  const campaignContacts = contacts.filter(c => c.campaignId === campaign.id);
                  const allSelected = campaignContacts.length > 0 && campaignContacts.every(c => selectedContactIds.has(c.id));
                  const someSelected = campaignContacts.some(c => selectedContactIds.has(c.id));
                  
                  return (
                  <CardContent className="border-t pt-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="font-medium text-sm">Phone Numbers ({campaignContacts.length})</h4>
                        {campaignContacts.length > 0 && (
                          <div className="flex items-center gap-2">
                            {someSelected && (
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => {
                                  const selectedIds = Array.from(selectedContactIds).filter(id => 
                                    campaignContacts.some(c => c.id === id)
                                  );
                                  if (confirm(`Delete ${selectedIds.length} selected phone numbers?`)) {
                                    bulkDeleteContactsMutation.mutate(selectedIds);
                                  }
                                }}
                                disabled={bulkDeleteContactsMutation.isPending}
                                data-testid="button-delete-selected"
                              >
                                <Trash2 className="mr-2 h-3 w-3" />
                                Delete Selected ({Array.from(selectedContactIds).filter(id => campaignContacts.some(c => c.id === id)).length})
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                      {campaignContacts.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No phone numbers uploaded yet</p>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 p-2 bg-muted/50 rounded">
                            <Checkbox
                              id={`select-all-${campaign.id}`}
                              checked={allSelected}
                              onCheckedChange={(checked) => {
                                const newSelected = new Set(selectedContactIds);
                                if (checked) {
                                  campaignContacts.forEach(c => newSelected.add(c.id));
                                } else {
                                  campaignContacts.forEach(c => newSelected.delete(c.id));
                                }
                                setSelectedContactIds(newSelected);
                              }}
                              data-testid={`checkbox-select-all-${campaign.id}`}
                            />
                            <label htmlFor={`select-all-${campaign.id}`} className="text-xs font-medium cursor-pointer">
                              Select All
                            </label>
                          </div>
                          <div className="max-h-64 overflow-y-auto space-y-2">
                            {campaignContacts.map((contact) => (
                              <div key={contact.id} className="flex items-center justify-between rounded bg-muted p-2 text-xs">
                                <div className="flex items-center gap-2">
                                  <Checkbox
                                    id={`contact-${contact.id}`}
                                    checked={selectedContactIds.has(contact.id)}
                                    onCheckedChange={(checked) => {
                                      const newSelected = new Set(selectedContactIds);
                                      if (checked) {
                                        newSelected.add(contact.id);
                                      } else {
                                        newSelected.delete(contact.id);
                                      }
                                      setSelectedContactIds(newSelected);
                                    }}
                                    data-testid={`checkbox-contact-${contact.id}`}
                                  />
                                  <div className="font-mono">{contact.phoneNumber} <span className="text-muted-foreground">({contact.timezone})</span></div>
                                </div>
                                <div className="flex items-center gap-1">
                                  {contact.doNotCall && <Badge variant="outline" className="text-xs">DNC</Badge>}
                                  <Badge variant={contact.status === "pending" ? "outline" : "secondary"} className="text-xs">{contact.status}</Badge>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 text-destructive hover:text-destructive"
                                    onClick={() => {
                                      if (confirm(`Delete ${contact.phoneNumber} from this campaign?`)) {
                                        deleteContactMutation.mutate(contact.id);
                                      }
                                    }}
                                    disabled={deleteContactMutation.isPending}
                                    data-testid={`button-delete-contact-${contact.id}`}
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </CardContent>
                  );
                })()}
              </Card>
            ))}
          </div>
        )}

        {selectedCampaign && (
          <Dialog open={!!selectedCampaign} onOpenChange={(open) => !open && setSelectedCampaign(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Call Individual Contact</DialogTitle>
                <DialogDescription>
                  Select a contact to call in {selectedCampaign.name}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Select Contact</label>
                  <select
                    id="contact-select"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    data-testid="select-contact-individual"
                    onChange={(e) => {
                      if (e.target.value) {
                        const contact = contacts.find(c => c.id === e.target.value);
                        if (contact) {
                          initiateCallMutation.mutate({
                            campaignId: selectedCampaign.id,
                            contactId: contact.id,
                            phoneNumber: contact.phoneNumber,
                          });
                        }
                      }
                    }}
                  >
                    <option value="">Choose a contact...</option>
                    {contacts
                      .filter(c => c.campaignId === selectedCampaign.id)
                      .map((contact) => (
                        <option key={contact.id} value={contact.id}>
                          {contact.phoneNumber}
                        </option>
                      ))}
                  </select>
                </div>
                {contacts.filter(c => c.campaignId === selectedCampaign.id).length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No contacts in this campaign. Upload phone numbers first.
                  </p>
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}

        <Dialog open={timezoneDialogOpen} onOpenChange={(open) => {
          setTimezoneDialogOpen(open);
          if (!open) {
            setCampaignForTimezoneFilter(null);
            setSelectedTimezones(["EST", "CST", "MST", "PST"]);
          }
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Select Timezones to Dial</DialogTitle>
              <DialogDescription>
                Choose which timezone contacts to call in "{campaignForTimezoneFilter?.name}"
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {campaignForTimezoneFilter && (() => {
                const counts = getTimezoneContactCounts(campaignForTimezoneFilter.id);
                const totalSelected = (selectedTimezones.includes("EST") ? counts.EST : 0) +
                                       (selectedTimezones.includes("CST") ? counts.CST : 0) +
                                       (selectedTimezones.includes("MST") ? counts.MST : 0) +
                                       (selectedTimezones.includes("PST") ? counts.PST : 0);
                return (
                  <>
                    <div className="space-y-3">
                      {(["EST", "CST", "MST", "PST"] as const).map((tz) => (
                        <div 
                          key={tz}
                          className="flex items-center justify-between rounded-md border p-3 hover-elevate cursor-pointer"
                          onClick={() => toggleTimezone(tz)}
                          data-testid={`timezone-${tz.toLowerCase()}`}
                        >
                          <div className="flex items-center gap-3">
                            <Checkbox 
                              checked={selectedTimezones.includes(tz)}
                              onClick={(e) => e.stopPropagation()}
                              onCheckedChange={() => toggleTimezone(tz)}
                              data-testid={`checkbox-${tz.toLowerCase()}`}
                            />
                            <span className="font-medium">{tz}</span>
                          </div>
                          <Badge variant="secondary">
                            {counts[tz]} contacts
                          </Badge>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between border-t pt-4">
                      <div className="text-sm text-muted-foreground">
                        {totalSelected} contacts will be called
                      </div>
                      <div className="flex gap-2">
                        <Button 
                          variant="outline" 
                          onClick={() => {
                            setTimezoneDialogOpen(false);
                            setCampaignForTimezoneFilter(null);
                            setSelectedTimezones(["EST", "CST", "MST", "PST"]);
                          }}
                          data-testid="button-cancel-timezone"
                        >
                          Cancel
                        </Button>
                        <Button 
                          onClick={handleConfirmBulkCall}
                          disabled={bulkCallMutation.isPending || selectedTimezones.length === 0}
                          data-testid="button-start-calling"
                        >
                          {bulkCallMutation.isPending ? "Starting..." : "Start Calling"}
                        </Button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
