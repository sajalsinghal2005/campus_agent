export type MockScenario =
  | "NORMAL"
  | "MISSING_INFORMATION"
  | "HUMAN_APPROVAL"
  | "ESCALATION"
  | "VERIFICATION_FAILURE"
  |"VERIFICATION_ALWAYS_FAIL";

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

export async function mockInvestigation() {
  return `
Customer issue:
Customer has reported a delivery problem.

Relevant order:
ORD101

Current order status:
In Transit

Payment status:
Paid

Investigation findings:
The order requires further processing.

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

export async function mockVerificationNormal() {
  return `
Verification Status: VERIFIED
Resolution Valid: Yes
Issue Resolved: Yes
Pending Actions: None
Escalation Required: No
Reason: The resolution successfully addresses the customer's issue.
Next Agent: Communication Agent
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
Your delivery issue has been successfully processed.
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

export async function mockCommunicationEscalation() {
  return `
Your issue requires additional assistance.
We have escalated your case to our support team.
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
  query.includes("verification failure") ||
  query.includes("retry resolution") ||
  query.includes("resolution failed")
) {
  return "VERIFICATION_FAILURE";
}

  // Human approval
  
  if (
    query.includes("approval") ||
    query.includes("refund")
  ) {
    return "HUMAN_APPROVAL";
  }

  // Missing information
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

/* ============================================================
   RE-PLANNING / VERIFICATION FAILURE CASE
   ============================================================ */

export async function mockPolicyReplan() {
  return `
Policy Status: APPROVED
Eligibility: Eligible
Missing Information: None
Approval Required: No
Allowed Action: RETRY_RESOLUTION
Next Agent: Resolution Agent
Reason: The previous resolution attempt was unsuccessful and can be retried.
`;
}

export async function mockResolutionFailed() {
  return `
Resolution Status: FAILED
Action: RESOLVE_DELIVERY_DELAY
Result: The previous resolution attempt could not be completed.
Customer Action Required: No
`;
}

export async function mockVerificationFailed() {
  return `
Verification Status: FAILED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Delivery resolution must be retried.
Escalation Required: No
Reason: The previous resolution attempt did not successfully resolve the issue.
Next Agent: Resolution Agent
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

export async function mockVerificationRetrySuccess() {
  return `
Verification Status: VERIFIED
Resolution Valid: Yes
Issue Resolved: Yes
Pending Actions: None
Escalation Required: No
Reason: The retry successfully resolved the customer's issue.
Next Agent: Communication Agent
`;
}

export async function mockCommunicationReplan() {
  return `
Your delivery issue has now been successfully resolved after additional processing.
No further action is required from you.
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

export async function mockVerificationAlwaysFail() {
  return `
Verification Status: FAILED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Delivery resolution must be retried.
Escalation Required: No
Reason: The resolution attempt failed again.
Next Agent: Resolution Agent
`;
}

