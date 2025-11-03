"use client";
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  MoreHorizontal,
  PlusCircle,
  Pencil,
  Trash2,
  Lock,
  FileUp,
  FileDown,
  CheckCircle,
  XCircle,
  LogIn,
  ArrowUpDown,
  Copy,
  Check,
  KeyRound,
} from "lucide-react";
import { type Customer } from "@/lib/data";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { customerSchema, type CustomerSchema } from "@/lib/schemas";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Papa from "papaparse";
import { useToast } from "@/hooks/use-toast";
import { useCollection, useFirestore, useMemoFirebase } from "@/firebase";
import {
  collection,
  doc,
  writeBatch,
} from "firebase/firestore";
import { setDocumentNonBlocking, deleteDocumentNonBlocking } from "@/firebase/non-blocking-updates";
import { cn } from "@/lib/utils";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { z } from "zod";
import { resetUserPassword } from "@/ai/flows/admin-flow";


const generateCustomerId = (name: string, phone?: string) => {
    const namePart = name.split(' ')[0].slice(0, 4).toLowerCase();
    const phonePart = phone ? phone.slice(-3) : Math.floor(100 + Math.random() * 900).toString();
    return `${namePart}${phonePart}`;
};

const formSchema = customerSchema.extend({
  password: z.string().optional(),
});

type FormSchema = z.infer<typeof formSchema>;

const passwordResetSchema = z.object({
  newPassword: z.string().min(6, "Password must be at least 6 characters."),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type PasswordResetSchema = z.infer<typeof passwordResetSchema>;


function CustomerForm({
  customer,
  onSave,
  onCancel,
}: {
  customer?: Customer;
  onSave: (data: Customer, password?: string) => void;
  onCancel: () => void;
}) {
  const firestore = useFirestore();
  const form = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: customer ? {name: customer.name, email: customer.email, phone: customer.phone} : { name: "", email: "", phone: "", password: "" },
    mode: "onChange",
  });

  React.useEffect(() => {
    const defaultVals = customer ? {name: customer.name, email: customer.email, phone: customer.phone} : { name: "", email: "", phone: "", password: "" };
    form.reset(defaultVals);
  }, [customer, form]);

  function onSubmit(data: FormSchema) {
    if (!firestore) return;
    const newId = customer ? customer.id : generateCustomerId(data.name, data.phone);
    onSave({
      id: newId,
      name: data.name,
      email: data.email || "",
      phone: data.phone || "",
      joinDate: customer ? customer.joinDate : new Date().toLocaleDateString('en-CA'),
    }, data.password);
  }

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="font-headline">
          {customer ? "Edit Customer" : "Add New Customer"}
        </CardTitle>
        <CardDescription>
          {customer
            ? "Update the details for this customer."
            : "Fill in the details for the new customer and set their initial password."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input placeholder="John Doe" {...field} />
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
                    <Input placeholder="john@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number (Optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="(123) 456-7890" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             {!customer && (
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="Set an initial password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="submit">
                {customer ? "Save Changes" : "Create Customer"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

function PasswordResetDialog({
  customer,
  open,
  onOpenChange,
  onPasswordReset,
}: {
  customer: Customer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPasswordReset: (password: string) => Promise<void>;
}) {
  const form = useForm<PasswordResetSchema>({
    resolver: zodResolver(passwordResetSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });
  const [isResetting, setIsResetting] = useState(false);

  const onSubmit = async (data: PasswordResetSchema) => {
    if (!customer) return;
    setIsResetting(true);
    try {
      await onPasswordReset(data.newPassword);
      onOpenChange(false);
      form.reset();
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset Password for {customer?.name}</DialogTitle>
          <DialogDescription>
            Enter a new password for this user. They will be able to log in with this new password immediately.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New Password</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="Enter new password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm New Password</FormLabel>
                  <FormControl>
                    <Input type="password" placeholder="Confirm new password" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isResetting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isResetting}>
                {isResetting ? "Resetting..." : "Reset Password"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}


function CustomerRow({ customer, index, onEdit, onImpersonate, onDelete, onResetPassword }: { customer: Customer, index: number, onEdit: (c: Customer) => void, onImpersonate: (c: Customer) => void, onDelete: (id: string) => void, onResetPassword: (c: Customer) => void }) {
    const { isCopied, copyToClipboard } = useCopyToClipboard();
    
    const handleCopy = () => {
        copyToClipboard(customer.id);
    }
    
    const itemVariants = {
        hidden: { y: 20, opacity: 0 },
        visible: {
            y: 0,
            opacity: 1,
            transition: {
                duration: 0.3,
                ease: "easeOut",
            },
        },
    };
    
    return (
        <motion.tr
            key={customer.id}
            variants={itemVariants}
            className="border-b"
            whileHover={{ scale: 1.02 }}
            transition={{ duration: 0.2 }}
            >
            <TableCell className="font-medium">{index + 1}</TableCell>
            <TableCell>
                <Button variant="ghost" size="sm" onClick={handleCopy} className="font-medium">
                    <span className="truncate max-w-[80px]">{customer.id}</span>
                     {isCopied ? <Check className="ml-2 h-4 w-4 text-green-500" /> : <Copy className="ml-2 h-4 w-4 text-muted-foreground" />}
                </Button>
            </TableCell>
            <TableCell className="font-medium">{customer.name}</TableCell>
            <TableCell>{customer.email}</TableCell>
            <TableCell>{customer.phone}</TableCell>
            <TableCell>{customer.joinDate}</TableCell>
            <TableCell>
                <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                    aria-haspopup="true"
                    size="icon"
                    variant="ghost"
                    >
                    <MoreHorizontal className="h-4 w-4" />
                    <span className="sr-only">Toggle menu</span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onEdit(customer)}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onImpersonate(customer)}>
                        <LogIn className="mr-2 h-4 w-4" /> Login as User
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onResetPassword(customer)}>
                        <KeyRound className="mr-2 h-4 w-4" /> Reset Password
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                    className="text-red-500 focus:text-red-500"
                    onClick={() => onDelete(customer.id)}
                    >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                </DropdownMenuContent>
                </DropdownMenu>
            </TableCell>
        </motion.tr>
    )
}


export default function CustomersPage() {
  const { user, impersonateUser, signUp } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();

  const customersQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return collection(firestore, "customers")
    }, [firestore]);
  const { data: customers, isLoading } = useCollection<Customer>(customersQuery);

  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | undefined>(
    undefined
  );
  const [passwordResetCustomer, setPasswordResetCustomer] = useState<Customer | null>(null);
  const [previewCustomers, setPreviewCustomers] = useState<Customer[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sortConfig, setSortConfig] = useState<{ key: keyof Customer; direction: 'ascending' | 'descending' }>({ key: 'joinDate', direction: 'descending' });

  const sortedCustomers = useMemo(() => {
    if (!customers) return [];
    const sortableCustomers = [...customers];
    if (sortConfig !== null) {
      sortableCustomers.sort((a, b) => {
        if (a[sortConfig.key] < b[sortConfig.key]) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (a[sortConfig.key] > b[sortConfig.key]) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableCustomers;
  }, [customers, sortConfig]);

  const requestSort = (key: keyof Customer) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };


  useEffect(() => {
    if (user && user.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [user, router]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="flex justify-center items-center h-full">
         <Card className="w-full max-w-md">
            <CardHeader>
                <CardTitle>Permission Denied</CardTitle>
                <CardDescription>You do not have permission to access this page.</CardDescription>
            </CardHeader>
            <CardContent>
                <Alert variant="destructive">
                    <Lock className="h-4 w-4" />
                    <AlertTitle>Admin Access Required</AlertTitle>
                    <AlertDescription>
                        This feature is only available to administrators.
                    </AlertDescription>
                </Alert>
                 <Button onClick={() => router.push('/dashboard')} className="mt-4 w-full">
                    Return to Dashboard
                </Button>
            </CardContent>
        </Card>
      </div>
    );
  }

  const handleSave = async (customer: Customer, password?: string) => {
    if (!firestore) return;

    if (editingCustomer) { // This is an update
      const customerRef = doc(firestore, "customers", customer.id);
      setDocumentNonBlocking(customerRef, customer, { merge: true });
      toast({
        title: "Customer Updated",
        description: `${customer.name} has been saved successfully.`
      });
    } else { // This is a new customer creation
      if (!password) {
        toast({
          variant: "destructive",
          title: "Password Required",
          description: "A password is required to create a new customer account.",
        });
        return;
      }
      try {
        // Step 1: Create Firebase Auth user
        await signUp(customer.email, password);

        // Step 2: Save customer profile to Firestore
        const customerRef = doc(firestore, "customers", customer.id);
        setDocumentNonBlocking(customerRef, customer, { merge: true });
        
        toast({
          title: "Customer Created",
          description: `${customer.name} has been created and their account is active.`
        });
      } catch (error: any) {
        console.error("Error creating customer:", error);
        toast({
          variant: "destructive",
          title: "Creation Failed",
          description: error.message || "Could not create the customer account. The email might already be in use.",
        });
        return; // Stop execution if auth creation fails
      }
    }

    setShowForm(false);
    setEditingCustomer(undefined);
  };

  const handleDelete = (customerId: string) => {
    if (!firestore) return;
    const customerRef = doc(firestore, "customers", customerId);
    deleteDocumentNonBlocking(customerRef);
    toast({
      title: "Customer Deleted",
      description: "The customer has been removed.",
      variant: "destructive"
    });
  };
  
  const handleAddNew = () => {
    setEditingCustomer(undefined);
    setShowForm(true);
  }

  const handleEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setShowForm(true);
  }
  
  const handleImpersonate = async (customer: Customer) => {
    try {
      if (!customer.email) {
        toast({
          variant: "destructive",
          title: "Impersonation Failed",
          description: "This user does not have an email address to log in with.",
        });
        return;
      }
      await impersonateUser(customer.email, 'password123'); // This temporary password will need a more robust solution
      router.push('/dashboard');
      toast({
        title: `Now viewing as ${customer.name}`,
        description: "You have successfully logged in as the selected user."
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Impersonation Failed",
        description: "Could not log in as this user. Please ensure you have set a password for them.",
      });
    }
  }

  const handleResetPassword = (customer: Customer) => {
    if (!customer.email) {
      toast({
        variant: "destructive",
        title: "Reset Failed",
        description: "Cannot reset password for a user without an email address.",
      });
      return;
    }
    setPasswordResetCustomer(customer);
  };

  const handlePasswordResetSubmit = async (newPassword: string) => {
    if (!passwordResetCustomer?.email) return;

    try {
      const result = await resetUserPassword({ email: passwordResetCustomer.email, newPassword });
      if (result.success) {
        toast({
          title: "Password Reset Successful",
          description: `Password for ${passwordResetCustomer.name} has been changed.`,
        });
      } else {
        throw new Error(result.message);
      }
    } catch (error: any) {
      console.error("Password reset failed in component:", error);
      toast({
        variant: "destructive",
        title: "Password Reset Failed",
        description: error.message || "An unexpected error occurred.",
      });
    }
  };


  const handleCancel = () => {
    setShowForm(false);
    setEditingCustomer(undefined);
  }

  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !firestore) {
      return;
    }

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        try {
          const newCustomers = results.data.map((row: any) => {
            const parsed = customerSchema.parse({
              name: row.name,
              email: row.email || "",
              phone: row.phone || "",
            });
            return {
              ...parsed,
              id: generateCustomerId(parsed.name, parsed.phone),
              joinDate: new Date().toLocaleDateString('en-CA'),
            };
          });
          
          setPreviewCustomers(newCustomers);
          toast({
            title: "Previewing Import",
            description: `${newCustomers.length} customers ready to be imported.`,
          });
        } catch (error) {
          toast({
            variant: "destructive",
            title: "Import Failed",
            description: "Please check the file format and data. Ensure column 'name' is present.",
          });
        } finally {
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
      },
      error: (error) => {
        toast({
            variant: "destructive",
            title: "Import Error",
            description: `An error occurred while parsing the file: ${error.message}`,
          });
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
      }
    });
  };

  const handleSubmitImport = () => {
    if (!firestore) return;
    const batch = writeBatch(firestore);
    previewCustomers.forEach((customer) => {
      const docRef = doc(firestore, "customers", customer.id);
      batch.set(docRef, customer);
    });

    batch.commit().then(() => {
      toast({
        title: "Import Successful",
        description: `${previewCustomers.length} customers have been added.`,
      });
      setPreviewCustomers([]);
    }).catch(err => {
       toast({
        variant: "destructive",
        title: "Import Error",
        description: `An error occurred while saving to the database: ${err.message}`,
      });
    });
  };

  const handleCancelImport = () => {
    setPreviewCustomers([]);
  };

  const handleDownloadTemplate = () => {
    const csvContent = "name,email,phone\n";
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "customer-template.csv");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05,
      },
    },
  };

  const SortableHeader = ({
    label,
    sortKey,
  }: {
    label: string;
    sortKey: keyof Customer;
  }) => (
    <TableHead>
      <Button
        variant="ghost"
        onClick={() => requestSort(sortKey)}
        className="px-0 hover:bg-transparent"
      >
        {label}
        <ArrowUpDown className={cn("ml-2 h-4 w-4", sortConfig.key === sortKey ? "text-foreground" : "text-muted-foreground/50" )} />
      </Button>
    </TableHead>
  );


  return (
    <div className="space-y-6">
      <PasswordResetDialog
        customer={passwordResetCustomer}
        open={!!passwordResetCustomer}
        onOpenChange={(open) => !open && setPasswordResetCustomer(null)}
        onPasswordReset={handlePasswordResetSubmit}
      />
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
          >
            <CustomerForm
              customer={editingCustomer}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewCustomers.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
          >
            <Card>
              <CardHeader>
                <CardTitle>CSV Import Preview</CardTitle>
                <CardDescription>
                  Review the customers below. Click "Submit Import" to add them to your customer list.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-60 overflow-y-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Phone</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {previewCustomers.map((customer, index) => (
                                <TableRow key={index}>
                                    <TableCell>{customer.name}</TableCell>
                                    <TableCell>{customer.email}</TableCell>
                                    <TableCell>{customer.phone}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
                 <div className="flex justify-end gap-2 mt-4">
                    <Button variant="outline" onClick={handleCancelImport}>
                        <XCircle className="mr-2 h-4 w-4" />
                        Cancel
                    </Button>
                    <Button onClick={handleSubmitImport}>
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Submit Import
                    </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        initial="hidden"
        animate="visible"
        variants={{
          visible: {
            transition: {
              staggerChildren: 0.1,
            },
          },
        }}
      >
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="font-headline">Customers</CardTitle>
                <CardDescription>
                  Manage your customers and their information.
                </CardDescription>
              </div>
              {!showForm && (
                <div className="flex gap-2">
                   <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept=".csv"
                    onChange={handleFileImport}
                  />
                  <Button size="sm" variant="outline" onClick={handleDownloadTemplate}>
                    <FileDown className="mr-2 h-4 w-4" />
                    Download Template
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    <FileUp className="mr-2 h-4 w-4" />
                    Import from CSV
                  </Button>
                  <Button size="sm" onClick={handleAddNew}>
                    <PlusCircle className="mr-2 h-4 w-4" />
                    Add Customer
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sr. No.</TableHead>
                  <SortableHeader label="Customer ID" sortKey="id" />
                  <SortableHeader label="Name" sortKey="name" />
                  <SortableHeader label="Email" sortKey="email" />
                  <SortableHeader label="Phone" sortKey="phone" />
                  <SortableHeader label="Join Date" sortKey="joinDate" />
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <motion.tbody
                variants={containerVariants}
                initial="hidden"
                animate="visible"
              >
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center">Loading customers...</TableCell>
                  </TableRow>
                )}
                {!isLoading && sortedCustomers.map((customer, index) => (
                  <CustomerRow 
                    key={customer.id}
                    customer={customer}
                    index={index}
                    onEdit={handleEdit}
                    onImpersonate={handleImpersonate}
                    onDelete={handleDelete}
                    onResetPassword={handleResetPassword}
                  />
                ))}
                 {!isLoading && sortedCustomers.length === 0 && (
                    <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground">No customers found.</TableCell>
                    </TableRow>
                )}
              </motion.tbody>
            </Table>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
