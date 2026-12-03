"use client";
import { Copy, MailCheck } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/providers/ToastProvider";
import type { Invitation } from "@/lib/types";

/** Shows the result of an invite / password reset; reveals the temp password only when email delivery is not configured. */
export function InvitationNotice({ invitation, onClose }: { invitation: Invitation; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal title="Invitation ready" onClose={onClose} width="max-w-md" footer={<Button onClick={onClose}>Done</Button>}>
      {invitation.delivered ? (
        <p className="flex items-center gap-2"><MailCheck className="size-4 text-success" />Login details were emailed to <b>{invitation.email}</b>.</p>
      ) : (
        <div className="space-y-3">
          <p className="text-[13px] text-muted">Email isn&apos;t configured on the server, so share these sign-in details securely. They&apos;re shown only once, and the user must change the password at first sign-in.</p>
          <div className="space-y-1.5 rounded-md bg-surface-2 p-3 font-mono text-[13px]">
            <div>Email: {invitation.email}</div>
            <div>Temporary password: {invitation.temp_password}</div>
          </div>
          <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(`Email: ${invitation.email}\nTemporary password: ${invitation.temp_password}`); toast.success("Copied"); }}>
            <Copy className="size-3.5" />Copy
          </Button>
        </div>
      )}
    </Modal>
  );
}
