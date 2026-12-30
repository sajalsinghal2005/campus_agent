export type MockScenario =
  | "NORMAL"
  | "MISSING_INFORMATION"
  | "HUMAN_APPROVAL"
  | "ESCALATION"
  | "VERIFICATION_FAILURE"
  | "VERIFICATION_ALWAYS_FAIL"
  | "CREATE_SUPPORT_TICKET"
  | "UNVERIFIED_POLICY"
  | "UNKNOWN_ACTION";

export async function mockIntake(
  customerQuery: string
) {
  return `
Customer Issue:
${customerQuery}

Important Information:
Customer has reported a support issue.

Issue Summary:
The customer's issue has been received and is ready for investigation.
`;
}

export async function mockPolicyCreateSupportTicket() {
  return `
Policy Status: APPROVED
Eligibility: Eligible
Missing Information: None
Approval Required: No
Allowed Action: CREATE_SUPPORT_TICKET
Next Agent: Resolution Agent
Reason: A support ticket may be created for this issue.
`;
}

export async function mockPolicyUnverified() {
  return `
Policy Status: REVIEW_REQUIRED
Eligibility: Cannot be determined
Missing Information: None
Approval Required: No
Allowed Action: RESOLVE_DELIVERY_DELAY
Next Agent: Human Support
Reason: The policy decision could not be verified.
`;
}

export async function mockClassification() {
  return `
Issue Category: Delivery
Priority: MEDIUM
Urgency: HIGH
Investigation Required: Yes
Next Agent: Investigation Agent
Reason: The customer issue requires investigation.
`;
}

export async function mockResolutionCreateSupportTicket() {
  return `
Resolution Status: APPROVED
Action: CREATE_SUPPORT_TICKET
Reasoning: A support ticket is the approved way to track this issue.
Resolution Steps:
- Create a support ticket for the customer issue.

Missing Information:
- None
`;
}

export async function mockResolutionUnknownAction() {
  return `
Resolution Status: APPROVED
Action: EXECUTE_UNRECOGNIZED_ACTION
Reasoning: This mock scenario verifies unsupported actions are blocked.
`;
}

export function mockExecution(
  approvedAction: string,
  orderId: string,
  scenario: MockScenario,
  isRetry: boolean,
  customerId: string
) {
  const shouldFail =
    scenario === "VERIFICATION_ALWAYS_FAIL" ||
    (scenario === "VERIFICATION_FAILURE" && !isRetry);

  if (shouldFail) {
    return `
Execution Status: FAILED
Action: ${approvedAction}
Result: Mock execution failed for this retry scenario.
Ticket ID: N/A
Error: Mock execution failure
`;
  }

  if (approvedAction === "RESOLVE_DELIVERY_DELAY") {
    const orderBelongsToCustomer =
      (orderId === "ORD101" && customerId === "CUS101") ||
      (orderId === "ORD102" && customerId === "CUS102") ||
      (orderId === "ORD103" && customerId === "CUS101");

    if (!orderBelongsToCustomer || orderId !== "ORD101") {
      return `
Execution Status: FAILED
Action: ${approvedAction}
Result: The investigated order is not eligible for mock delivery resolution.
Ticket ID: N/A
Error: Order not eligible
`;
    }

    return `
Execution Status: SUCCESS
Action: ${approvedAction}
Result: Mock delivery resolution completed for investigated order ${orderId}.
Ticket ID: N/A
Error: None
`;
  }

  if (approvedAction === "CREATE_SUPPORT_TICKET") {
    return `
Execution Status: SUCCESS
Action: ${approvedAction}
Result: Mock support ticket creation completed.
Ticket ID: N/A
Error: None
`;
  }

  return `
Execution Status: FAILED
Action: ${approvedAction}
Result: Action is not supported in mock execution.
Ticket ID: N/A
Error: Unsupported mock action
`;
}

export async function mockInvestigation(
  customerId: string,
  missingOrderInformation = false
) {
  const orderId = missingOrderInformation
    ? "None"
    : customerId === "CUS101"
      ? "ORD101"
      : customerId === "CUS102"
        ? "ORD102"
        : "None";
  const expectedDeliveryDate =
    orderId === "ORD101" || orderId === "ORD102"
      ? new Date(Date.now() - 6 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split("T")[0]
      : "Unknown";

  return `
Customer issue:
Customer has reported a delivery problem.

Relevant order:
${orderId}

Current order status:
${orderId === "ORD101" ? "In Transit" : orderId === "ORD102" ? "Delivered" : "Unknown"}

Delivery status:
${orderId === "ORD101" ? "Delayed" : orderId === "ORD102" ? "On Time" : "Unknown"}

Expected delivery date:
${expectedDeliveryDate}

Payment status:
${orderId === "None" ? "Unknown" : "Paid"}

Investigation findings:
${orderId === "ORD101" ? "The order requires further processing." : "No delayed order was found for this customer."}

Missing information:
None

Investigation status:
Completed
`;
}


/* ============================================================
   NORMAL CASE
   ============================================================ */

export async function mockPolicyNormal() {
  return `
Policy Status: APPROVED
Eligibility: Eligible
Missing Information: None
Approval Required: No
Allowed Action: RESOLVE_DELIVERY_DELAY
Next Agent: Resolution Agent
Reason: The issue can be resolved using the standard process.
`;
}

export async function mockResolutionNormal() {
  return `
Resolution Status: COMPLETED
Action: RESOLVE_DELIVERY_DELAY
Result: Delivery delay case has been processed successfully.
Customer Action Required: No
`;
}

/* ============================================================
   MISSING INFORMATION CASE
   ============================================================ */

export async function mockPolicyMissingInformation() {
  return `
Policy Status: INCOMPLETE
Eligibility: Cannot be determined
Missing Information: Order Number
Approval Required: No
Allowed Action: REQUEST_INFORMATION
Next Agent: Communication Agent
Reason: The customer's order number is required before the case can proceed.
`;
}


/* ============================================================
   HUMAN APPROVAL CASE
   ============================================================ */

export async function mockPolicyHumanApproval() {
  return `
Policy Status: APPROVED_WITH_AUTHORIZATION
Eligibility: Eligible
Missing Information: None
Approval Required: Yes
Allowed Action: REQUEST_REFUND
Next Agent: Human Approval
Reason: A refund requires human approval.
`;
}


/* ============================================================
   ESCALATION CASE
   ============================================================ */

export async function mockPolicyEscalation() {
  return `
Policy Status: ESCALATE
Eligibility: Cannot be determined
Missing Information: None
Approval Required: No
Allowed Action: None
Next Agent: Human Support
Reason: The case requires human intervention.
`;
}


/* ============================================================
   COMMUNICATION
   ============================================================ */

export async function mockCommunicationNormal() {
  return `
Your delivery issue has been successfully resolved.
No further action is required from you.
`;
}

export async function mockCommunicationMissingInformation() {
  return `
We need your order number to investigate your issue.
Please provide your order number so we can continue.
`;
}

export async function mockCommunicationHumanApproval() {
  return `
Your request requires approval before the action can be completed.
Your case has been sent for human approval.
`;
}

/* ============================================================
   SCENARIO SELECTOR
   ============================================================ */

export function detectScenario(
  customerQuery: string
): MockScenario {

  const query = customerQuery.toLowerCase();
  if (
  query.includes("always fail") ||
  query.includes("maximum retry") ||
  query.includes("max retry")
) {
  return "VERIFICATION_ALWAYS_FAIL";
}
  if (
    query.includes("create support ticket") ||
    query.includes("support ticket")
  ) {
    return "CREATE_SUPPORT_TICKET";
  }
  if (query.includes("unknown action")) {
    return "UNKNOWN_ACTION";
  }
  if (query.includes("unverified policy")) {
    return "UNVERIFIED_POLICY";
  }
  if (
  query.includes("verification failure") ||
  query.includes("retry resolution") ||
  query.includes("resolution failed")
) {
  return "VERIFICATION_FAILURE";
}
  if (
    query.includes("don't know my order number") ||
    query.includes("dont know my order number") ||
    query.includes("don't know the order number") ||
    query.includes("dont know the order number") ||
    query.includes("no order number") ||
    query.includes("missing information") ||
    query.includes("forgot my order number")
  ) {
    return "MISSING_INFORMATION";
  }

  // Human approval

  if (
    query.includes("approval") ||
    query.includes("refund")
  ) {
    return "HUMAN_APPROVAL";
  }

  // Human escalation
  if (
    query.includes("human support") ||
    query.includes("manager") ||
    query.includes("escalate")
  ) {
    return "ESCALATION";
  }

  return "NORMAL";
}

export async function mockResolutionFailed() {
  return `
Resolution Status: FAILED
Action: RESOLVE_DELIVERY_DELAY
Result: The previous resolution attempt could not be completed.
Customer Action Required: No
`;
}

export async function mockResolutionRetry() {
  return `
Resolution Status: COMPLETED
Action: RESOLVE_DELIVERY_DELAY
Result: The delivery issue was successfully resolved after retry.
Customer Action Required: No
`;
}

export async function mockResolutionAlwaysFail() {
  return `
Resolution Status: FAILED
Action: RESOLVE_DELIVERY_DELAY
Result: The resolution attempt failed again.
Customer Action Required: No
`;
}

