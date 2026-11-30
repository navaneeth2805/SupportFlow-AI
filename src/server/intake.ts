/** Node 24 executes the type-stripped HTTP boundary directly. */
export type SupportSubmission = {
  name?: string; email?: string; customer_id?: string; subject?: string;
  message: string; channel?: string; priority?: string; language?: string;
  order_id?: string; product?: string; consent?: boolean|string|number;
};
export type Receipt = {success:boolean; ticket_id:string; status?:string; escalated?:boolean; response?:string; message?:string; error?:string};
export function receiptStatus(receipt:Receipt):number {
  if (!receipt.success) return 500;
  return receipt.status === 'processing' ? 202 : 200;
}
export function intakeKey(value:string|null):string|null {
  return value && /^[a-zA-Z0-9._-]{1,128}$/.test(value) ? value : null;
}

