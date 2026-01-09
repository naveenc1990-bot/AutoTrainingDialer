import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Upload, Trash2, Phone, PhoneCall } from "lucide-react";
import { useState, useMemo } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertContactSchema, type Contact, type Campaign } from "@shared/schema";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const formSchema = insertContactSchema.extend({
  phoneNumber: insertContactSchema.shape.phoneNumber.regex(/^\+?1?\d{10,15}$/, "Invalid phone number format"),
});

type FormData = z.infer<typeof formSchema>;

const quickDialSchema = z.object({
  phoneNumber: z.string().regex(/^\+?1?\d{10,15}$/, "Invalid phone number format"),
  campaignId: z.string().min(1, "Please select a campaign"),
});

type QuickDialData = z.infer<typeof quickDialSchema>;

export default function Contacts() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [quickDialOpen, setQuickDialOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const { toast } = useToast();

  const { data: contacts = [], isLoading } = useQuery<Contact[]>({
    queryKey: ["/api/contacts"],
  });

  const { data: campaigns = [] } = useQuery<Campaign[]>({
    queryKey: ["/api/campaigns"],
  });

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      phoneNumber: "",
      name: "",
      email: "",
      campaignId: "",
      status: "pending",
      validationStatus: "valid",
    },
  });

  const quickDialForm = useForm<QuickDialData>({
    resolver: zodResolver(quickDialSchema),
    defaultValues: {
      phoneNumber: "",
      campaignId: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormData) => {
      return await apiRequest("POST", "/api/contacts", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      setDialogOpen(false);
      form.reset();
      toast({
        title: "Contact added",
        description: "Contact has been added successfully.",
      });
    },
  });

  const quickDialMutation = useMutation({
    mutationFn: async (data: QuickDialData) => {
      return await apiRequest("POST", "/api/calls/quick-dial", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/call-logs"] });
      setQuickDialOpen(false);
      quickDialForm.reset();
      toast({
        title: "Call initiated",
        description: "Dialing the number now...",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Call failed",
        description: error.message || "Failed to initiate call",
        variant: "destructive",
      });
    },
  });

  const bulkCreateMutation = useMutation({
    mutationFn: async (phoneNumbers: string[]) => {
      return await apiRequest("POST", "/api/contacts/bulk", { phoneNumbers });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      setBulkDialogOpen(false);
      toast({
        title: "Contacts imported",
        description: `Successfully imported ${data.count} contacts.`,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/contacts/${id}`, undefined);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({
        title: "Contact deleted",
        description: "Contact has been removed.",
      });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      return await apiRequest("POST", "/api/contacts/bulk-delete", { ids });
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      setSelectedIds(new Set());
      toast({
        title: "Contacts deleted",
        description: `Successfully deleted ${data.deletedCount} contacts.`,
      });
    },
  });

  const allSelected = contacts.length > 0 && selectedIds.size === contacts.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < contacts.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(contacts.map(c => c.id)));
    }
  };

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    if (confirm(`Are you sure you want to delete ${selectedIds.size} contacts?`)) {
      bulkDeleteMutation.mutate(Array.from(selectedIds));
    }
  };

  const onSubmit = (data: FormData) => {
    createMutation.mutate(data);
  };

  const handleBulkImport = () => {
    const textarea = document.getElementById("bulk-numbers") as HTMLTextAreaElement;
    const numbers = textarea.value
      .split("\n")
      .map((n) => n.trim())
      .filter((n) => n.length > 0);

    if (numbers.length === 0) {
      toast({
        title: "Error",
        description: "Please enter at least one phone number.",
        variant: "destructive",
      });
      return;
    }

    bulkCreateMutation.mutate(numbers);
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto max-w-7xl space-y-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Phone Numbers</h1>
            <p className="text-sm text-muted-foreground">
              Manage contacts for your dialing campaigns
            </p>
          </div>
          <div className="flex gap-2">
            <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" data-testid="button-bulk-import">
                  <Upload className="mr-2 h-4 w-4" />
                  Bulk Import
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Bulk Import Phone Numbers</DialogTitle>
                  <DialogDescription>
                    Enter phone numbers, one per line (E.164 format recommended)
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <textarea
                    id="bulk-numbers"
                    className="min-h-[200px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm"
                    placeholder="+12125551234&#10;+13105555678&#10;+14155559999"
                    data-testid="input-bulk-numbers"
                  />
                  <div className="flex justify-end gap-3">
                    <Button
                      variant="outline"
                      onClick={() => setBulkDialogOpen(false)}
                      data-testid="button-cancel-bulk"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleBulkImport}
                      disabled={bulkCreateMutation.isPending}
                      data-testid="button-submit-bulk"
                    >
                      {bulkCreateMutation.isPending ? "Importing..." : "Import"}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-contact">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Contact
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Contact</DialogTitle>
                  <DialogDescription>
                    Add a phone number to your contact list
                  </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="phoneNumber"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone Number</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="+12125551234"
                              className="font-mono"
                              {...field}
                              data-testid="input-phone-number"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Name (Optional)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="John Doe"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-contact-name"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email (Optional)</FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="john@example.com"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-contact-email"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="campaignId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Campaign (Optional)</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger data-testid="select-campaign">
                                <SelectValue placeholder="No campaign selected" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {campaigns.map((campaign) => (
                                <SelectItem key={campaign.id} value={campaign.id}>
                                  {campaign.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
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
                      <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-contact">
                        {createMutation.isPending ? "Adding..." : "Add Contact"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
            <Dialog open={quickDialOpen} onOpenChange={setQuickDialOpen}>
              <DialogTrigger asChild>
                <Button variant="default" data-testid="button-quick-dial">
                  <PhoneCall className="mr-2 h-4 w-4" />
                  Quick Dial
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Quick Dial</DialogTitle>
                  <DialogDescription>
                    Call a number without adding it to contacts
                  </DialogDescription>
                </DialogHeader>
                <Form {...quickDialForm}>
                  <form onSubmit={quickDialForm.handleSubmit((data) => quickDialMutation.mutate(data))} className="space-y-4">
                    <FormField
                      control={quickDialForm.control}
                      name="phoneNumber"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone Number</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="+12125551234"
                              className="font-mono"
                              {...field}
                              data-testid="input-quick-dial-number"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={quickDialForm.control}
                      name="campaignId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Campaign</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <FormControl>
                              <SelectTrigger data-testid="select-quick-dial-campaign">
                                <SelectValue placeholder="Select campaign for IVR script" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {campaigns.map((campaign) => (
                                <SelectItem key={campaign.id} value={campaign.id}>
                                  {campaign.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex justify-end gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setQuickDialOpen(false)}
                        data-testid="button-cancel-quick-dial"
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={quickDialMutation.isPending} data-testid="button-dial-now">
                        {quickDialMutation.isPending ? "Dialing..." : "Dial Now"}
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {isLoading ? (
          <Card>
            <CardContent className="p-0">
              <div className="divide-y">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center gap-4 p-4">
                    <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : contacts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <Phone className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="mb-2 text-lg font-medium">No contacts yet</h3>
              <p className="mb-6 text-sm text-muted-foreground">
                Add contacts to start your dialing campaigns
              </p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setBulkDialogOpen(true)} data-testid="button-bulk-import-empty">
                  <Upload className="mr-2 h-4 w-4" />
                  Bulk Import
                </Button>
                <Button onClick={() => setDialogOpen(true)} data-testid="button-add-first-contact">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Contact
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-medium">Contact List</CardTitle>
                <CardDescription>{contacts.length} total contacts{selectedIds.size > 0 && ` (${selectedIds.size} selected)`}</CardDescription>
              </div>
              {selectedIds.size > 0 && (
                <Button
                  variant="destructive"
                  onClick={handleBulkDelete}
                  disabled={bulkDeleteMutation.isPending}
                  data-testid="button-bulk-delete"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  {bulkDeleteMutation.isPending ? "Deleting..." : `Delete ${selectedIds.size}`}
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                <div className="flex items-center gap-4 p-4 bg-muted/50">
                  <Checkbox
                    checked={allSelected}
                    ref={(el) => {
                      if (el) (el as any).indeterminate = someSelected;
                    }}
                    onCheckedChange={toggleSelectAll}
                    data-testid="checkbox-select-all"
                  />
                  <span className="text-sm font-medium text-muted-foreground">
                    {allSelected ? "Deselect All" : "Select All"}
                  </span>
                </div>
                {contacts.map((contact) => (
                  <div
                    key={contact.id}
                    className={`flex items-center gap-4 p-4 ${selectedIds.has(contact.id) ? "bg-muted/30" : ""}`}
                    data-testid={`contact-${contact.id}`}
                  >
                    <Checkbox
                      checked={selectedIds.has(contact.id)}
                      onCheckedChange={() => toggleSelect(contact.id)}
                      data-testid={`checkbox-${contact.id}`}
                    />
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                      <Phone className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div className="flex-1">
                      <p className="font-mono text-sm font-medium">{contact.phoneNumber}</p>
                      {contact.name && (
                        <p className="text-sm text-muted-foreground">{contact.name}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" data-testid={`status-${contact.id}`}>
                        {contact.status}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (confirm("Are you sure you want to delete this contact?")) {
                            deleteMutation.mutate(contact.id);
                          }
                        }}
                        data-testid={`button-delete-${contact.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
