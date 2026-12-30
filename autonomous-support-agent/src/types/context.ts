export interface CustomerContext {
  customerId: string;
}

export interface ExecutionContext extends CustomerContext {
  approvedAction: string;
  orderId: string;
  supportRequestId: string;
  customerIssue: string;
  issueCategory: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
}