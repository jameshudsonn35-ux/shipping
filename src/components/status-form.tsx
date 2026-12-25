"use client";

import { useState } from "react";
import { updateStatus } from "@/app/actions/staff";
import { statusLabel } from "@/lib/status";
import { ActionForm, Input, Select, Submit, Textarea } from "./form";

export function StatusForm({ shipmentId, transitions, places }: { shipmentId: string; transitions: string[]; places: { value: string; label: string }[] }) {
  const [status, setStatus] = useState("");
  return (
    <ActionForm action={updateStatus} reset>
      <input type="hidden" name="shipmentId" value={shipmentId} />
      <Select label="New status" name="status" placeholder="Choose a status" value={status} onChange={(event) => setStatus(event.target.value)} options={[...transitions.map((key) => ({ value: key, label: statusLabel(key) })), { value: "scan", label: "Add an update without changing status" }]} hint="Only valid next steps for this route are listed." />
      {status === "delivered" && <Input label="Received by" name="receivedBy" />}
      <Select label="Facility" name="locationId" placeholder="Not at a facility" options={places} hint="Facilities add a point to the map." />
      <Input label="Place, if not a facility" name="locationText" />
      <Textarea label="Message shown to the customer" name="note" rows={3} />
      <Input label="When it happened (UTC)" name="occurredAt" type="datetime-local" hint="Leave empty for now." />
      <Submit className="btn btn-accent w-full">Update shipment</Submit>
    </ActionForm>
  );
}
