import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldCheck, UserPlus } from "lucide-react";
import { authApi } from "@/services/himsApi";
import { UserRole } from "@/types";
import { extractErrorMessage, formatDateTime } from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select-field";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@/components/ui/table";

export function AdminPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("RECEPTION");
  const [password, setPassword] = useState("");

  const { data: usersData } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => authApi.listUsers({ page_size: 50 }),
  });

  const { data: auditData } = useQuery({
    queryKey: ["admin-audit-logs"],
    queryFn: () => authApi.listAuditLogs({ page_size: 30 }),
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      authApi.createUser({
        username,
        full_name: fullName,
        email,
        role,
        password,
      }),
    onSuccess: (u) => {
      toast.success(`Created staff user ${u.username} (${u.role})`);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setModalOpen(false);
      setUsername("");
      setFullName("");
      setEmail("");
      setPassword("");
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Administration &amp; Audit Logs</h1>
          <p className="text-xs text-slate-500">
            Manage staff role accounts and inspect security/clinical audit trail
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <UserPlus className="h-4 w-4" /> Create Staff User
        </Button>
      </div>

      {/* Staff Accounts */}
      <Card>
        <CardHeader>
          <CardTitle>System Staff Accounts ({usersData?.count ?? 0})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <TableWrapper>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usersData?.results.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono text-xs font-semibold">@{u.username}</TableCell>
                    <TableCell className="font-medium">{u.full_name}</TableCell>
                    <TableCell className="text-xs">{u.email}</TableCell>
                    <TableCell>
                      <Badge variant="default">{u.role}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.is_active ? "success" : "neutral"}>
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>
        </CardContent>
      </Card>

      {/* Audit Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Recent Security &amp; Clinical Audit Logs
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <TableWrapper>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditData?.results.map((log, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="text-xs">{formatDateTime(String(log.created_at))}</TableCell>
                    <TableCell className="text-xs font-medium">
                      {String(log.user_name || "System")} ({String(log.user_role || "")})
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{String(log.action)}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {String(log.entity_type)} #{String(log.entity_id)}
                    </TableCell>
                    <TableCell className="max-w-md truncate text-xs">{String(log.description)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrapper>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Staff Account</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Username *</Label>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Role *</Label>
              <SelectField value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                <option value="ADMIN">Admin</option>
                <option value="RECEPTION">Reception</option>
                <option value="DOCTOR">Doctor</option>
                <option value="NURSE">Nurse</option>
                <option value="BILLING">Billing</option>
                <option value="LAB">Lab</option>
              </SelectField>
            </div>
            <div className="space-y-1">
              <Label>Password (min 8 chars) *</Label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!username || !password || password.length < 8 || createUserMutation.isPending}
                onClick={() => createUserMutation.mutate()}
              >
                Create User
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
