import { run } from "@openai/agents";

import { intakeAgent } from "./intake.agent.js";
import { classificationAgent } from "./classification.agent.js";
import { investigationAgent } from "./investigation.agent.js";
import { policyAgent } from "./policy.agent.js";
import { resolutionAgent } from "./resolution.agent.js";
import { verificationAgent } from "./verification.agent.js";
import { communicationAgent } from "./communication.agent.js";

import {
  mockIntake,
  mockClassification,
  mockInvestigation,
  mockPolicyNormal,
  mockPolicyMissingInformation,
  mockPolicyHumanApproval,
  mockPolicyEscalation,
  mockResolutionNormal,
  mockVerificationNormal,
  mockCommunicationNormal,
  mockCommunicationMissingInformation,
  mockCommunicationHumanApproval,
  mockCommunicationEscalation,
  detectScenario,
  mockResolutionFailed,
  mockVerificationFailed,
  mockResolutionRetry,
  mockVerificationRetrySuccess,
  mockResolutionAlwaysFail,
mockVerificationAlwaysFail,
} from "./mockAgents.js";

const MAX_REPLANS = 2;

const MOCK_MODE = process.env.MOCK_MODE === "true";

function finalOutputText(output: any): string {
  return (
    output?.finalOutput?.toString?.() ??
    String(output?.finalOutput ?? "")
  );
}

function getPolicyDecision(policyOutput: string) {
  const lower = policyOutput.toLowerCase();

  const approvalRequired =
    lower.includes("approval required: yes");

  const missingInformation =
    lower.includes("missing information:") &&
    !lower.includes("missing information: none");

  const escalated =
    lower.includes("escalated") ||
    lower.includes("human support");

  return {
    approvalRequired,
    missingInformation,
    escalated,
  };
}

function getVerificationDecision(verificationOutput: string) {
  const lower = verificationOutput.toLowerCase();

  const verified =
    lower.includes("verification status: verified") ||
    lower.includes("resolution valid: yes");

  const failed =
    lower.includes("verification status: failed") ||
    lower.includes("resolution valid: no");

  const escalated =
    lower.includes("escalation required: yes") ||
    lower.includes("escalated");

  return {
    verified,
    failed,
    escalated,
  };
}

export async function runSupportWorkflow(
  customerQuery: string
) {
  console.log("\n==============================");
  console.log("   AUTONOMOUS SUPPORT AGENT");
  console.log("==============================");

  console.log(
    `\nMode: ${MOCK_MODE ? "MOCK" : "REAL LLM"}`
  );

  const scenario = MOCK_MODE
    ? await detectScenario(customerQuery)
    : "NORMAL";

  console.log(`Scenario: ${scenario}`);

  // ============================================================
  // 1. INTAKE
  // ============================================================

  console.log("\n▶ Running Intake Agent...");

  let intakeOutput: string;

  if (MOCK_MODE) {
    intakeOutput = await mockIntake(customerQuery);
  } else {
    const result = await run(
      intakeAgent,
      customerQuery
    );

    intakeOutput = finalOutputText(result);
  }

  console.log("\nINTAKE OUTPUT:");
  console.log(intakeOutput);

  // ============================================================
  // 2. CLASSIFICATION
  // ============================================================

  console.log("\n▶ Running Classification Agent...");

  let classificationOutput: string;

  if (MOCK_MODE) {
    classificationOutput = await mockClassification();
  } else {
    const result = await run(
      classificationAgent,
      intakeOutput
    );

    classificationOutput = finalOutputText(result);
  }

  console.log("\nCLASSIFICATION OUTPUT:");
  console.log(classificationOutput);

  // ============================================================
  // 3. INVESTIGATION
  // ============================================================

  console.log("\n▶ Running Investigation Agent...");

  let investigationOutput: string;

  if (MOCK_MODE) {
    investigationOutput = await mockInvestigation();
  } else {
    const result = await run(
      investigationAgent,
      intakeOutput
    );

    investigationOutput = finalOutputText(result);
  }

  console.log("\nINVESTIGATION OUTPUT:");
  console.log(investigationOutput);

  // ============================================================
  // 4. POLICY
  // ============================================================

  console.log("\n▶ Running Policy Agent...");

  let policyOutput: string;

  if (MOCK_MODE) {
    /*
     * IMPORTANT:
     *
     * VERIFICATION_FAILURE should first follow the
     * normal resolution path.
     *
     * The failure happens during Verification,
     * not during Policy.
     */
    if (
      scenario === "NORMAL" ||
      scenario === "VERIFICATION_FAILURE" ||
      scenario === "VERIFICATION_ALWAYS_FAIL"
    ) {
      policyOutput = await mockPolicyNormal();
    } else if (
      scenario === "MISSING_INFORMATION"
    ) {
      policyOutput =
        await mockPolicyMissingInformation();
    } else if (
      scenario === "HUMAN_APPROVAL"
    ) {
      policyOutput =
        await mockPolicyHumanApproval();
    } else {
      policyOutput =
        await mockPolicyEscalation();
    }
  } else {
    const result = await run(
      policyAgent,
      investigationOutput
    );

    policyOutput = finalOutputText(result);
  }

  console.log("\nPOLICY OUTPUT:");
  console.log(policyOutput);

  // ============================================================
  // POLICY DECISION
  // ============================================================

  const policyDecision =
    getPolicyDecision(policyOutput);

  console.log("\nPolicy Decision:");
  console.log(policyDecision);

  let resolutionOutput = "";
  let verificationOutput = "";

  // ============================================================
  // 5. CONDITIONAL ROUTING
  // ============================================================

  if (policyDecision.missingInformation) {
    console.log(
      "\n⚠ Missing information detected."
    );

    console.log(
      "→ Routing directly to Customer Clarification."
    );

    resolutionOutput = `
Resolution Status: NOT_EXECUTED
Action: REQUEST_INFORMATION
Reason: Required customer information is missing.
`;

    verificationOutput = `
Verification Status: PENDING
Resolution Valid: No
Issue Resolved: No
Pending Actions: Customer must provide the required information.
Escalation Required: No
Reason: The case cannot be resolved until missing information is provided.
Next Agent: Communication Agent
`;

  } else if (policyDecision.escalated) {
    console.log(
      "\n⚠ Policy requires human support."
    );

    console.log(
      "→ Routing to Human Support."
    );

    resolutionOutput = `
Resolution Status: ESCALATED
Action: ESCALATE
Reason: The case requires human support.
`;

    verificationOutput = `
Verification Status: ESCALATED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human support investigation required.
Escalation Required: Yes
Reason: The case requires human intervention.
Next Agent: Communication Agent
`;

  } else if (policyDecision.approvalRequired) {
    console.log(
      "\n⚠ Human approval required."
    );

    console.log(
      "→ Routing to Human Approval."
    );

    resolutionOutput = `
Resolution Status: PENDING_APPROVAL
Action: REQUEST_APPROVAL
Reason: The requested action requires human approval.
`;

    verificationOutput = `
Verification Status: PENDING_APPROVAL
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human approval required.
Escalation Required: Yes
Reason: The action cannot proceed without approval.
Next Agent: Communication Agent
`;

  } else {
    // ============================================================
    // 5A. RESOLUTION
    // ============================================================

    console.log(
      "\n✓ Policy allows resolution."
    );

    console.log(
      "→ Routing to Resolution Agent."
    );

    if (MOCK_MODE) {
      if (
        scenario === "VERIFICATION_FAILURE"
      ) {
        resolutionOutput =
          await mockResolutionFailed();
      } else if (
        scenario === "VERIFICATION_ALWAYS_FAIL"
      ) {
        resolutionOutput =
          await mockResolutionAlwaysFail();
      } else {
        resolutionOutput =
          await mockResolutionNormal();
      }
    } else {
      const result = await run(
        resolutionAgent,
        `
Customer Issue:
${intakeOutput}

Investigation:
${investigationOutput}

Policy:
${policyOutput}
`
      );

      resolutionOutput =
        finalOutputText(result);
    }

    console.log("\nRESOLUTION OUTPUT:");
    console.log(resolutionOutput);

    console.log(
      "\n✓ Resolution completed"
    );

    // ============================================================
    // 6. VERIFICATION
    // ============================================================

    console.log(
      "\n▶ Running Verification Agent..."
    );

    if (MOCK_MODE) {
      if (
        scenario === "VERIFICATION_FAILURE" ||
        scenario === "VERIFICATION_ALWAYS_FAIL"
      ) {
        verificationOutput =
          await mockVerificationFailed();
      } else {
        verificationOutput =
          await mockVerificationNormal();
      }
    } else {
      const result = await run(
        verificationAgent,
        `
Original Customer Issue:
${customerQuery}

Investigation:
${investigationOutput}

Policy:
${policyOutput}

Resolution:
${resolutionOutput}
`
      );

      verificationOutput =
        finalOutputText(result);
    }

    console.log(
      "\nVERIFICATION OUTPUT:"
    );
    console.log(verificationOutput);

    console.log(
      "\n✓ Verification completed"
    );
  }

  // ============================================================
  // 7. VERIFICATION DECISION
  // ============================================================

  let verificationDecision =
    getVerificationDecision(
      verificationOutput
    );

  let replanCount = 0;

  // ============================================================
  // 8. RE-PLANNING / RETRY LOOP
  // ============================================================

  while (
    verificationDecision.failed &&
    replanCount < MAX_REPLANS &&
    (scenario === "VERIFICATION_FAILURE" ||
      scenario === "VERIFICATION_ALWAYS_FAIL")
  ) {
    replanCount++;

    console.log(
      "\n⚠ Verification FAILED."
    );

    console.log(
      `→ Re-planning attempt ${replanCount}/${MAX_REPLANS}...`
    );

    console.log(
      "\n→ Retrying Resolution Agent..."
    );

   if (MOCK_MODE) {
  if (scenario === "VERIFICATION_ALWAYS_FAIL") {
    resolutionOutput = await mockResolutionAlwaysFail();
  } else {
    resolutionOutput = await mockResolutionRetry();
  }
}else {
      const retryPrompt = `
The previous resolution attempt failed verification.

Customer Issue:
${customerQuery}

Previous Resolution:
${resolutionOutput}

Verification Result:
${verificationOutput}

Re-plan the resolution and attempt the action again.

Return the updated resolution result.
`;

      const retryResult = await run(
        resolutionAgent,
        retryPrompt
      );

      resolutionOutput =
        finalOutputText(retryResult);
    }

    console.log(
      "\nRETRY RESOLUTION OUTPUT:"
    );

    console.log(resolutionOutput);

    // ----------------------------------------------------------
    // Verification after retry
    // ----------------------------------------------------------

    console.log(
      "\n→ Running Verification Agent again..."
    );

  if (MOCK_MODE) {
  if (scenario === "VERIFICATION_ALWAYS_FAIL") {
    verificationOutput = await mockVerificationAlwaysFail();
  } else {
    verificationOutput = await mockVerificationRetrySuccess();
  }
} else {
      const retryVerificationPrompt = `
Verify the retry resolution.

Customer Issue:
${customerQuery}

Investigation:
${investigationOutput}

Policy:
${policyOutput}

Resolution Retry:
${resolutionOutput}

Determine whether the issue is now resolved.

Return only the verification result.
`;

      const retryVerificationResult =
        await run(
          verificationAgent,
          retryVerificationPrompt
        );

      verificationOutput =
        finalOutputText(
          retryVerificationResult
        );
    }

    console.log(
      "\nVERIFICATION AFTER RE-PLAN:"
    );

    console.log(verificationOutput);

    verificationDecision =
      getVerificationDecision(
        verificationOutput
      );

    console.log(
      "\nUpdated Verification Decision:"
    );

    console.log(verificationDecision);

    // ----------------------------------------------------------
    // Stop immediately if retry succeeded
    // ----------------------------------------------------------

    if (verificationDecision.verified) {
      console.log(
        "\n✓ Re-planning successful."
      );

      console.log(
        `→ Issue resolved after ${replanCount} attempt(s).`
      );

      break;
    }
  }

  // ============================================================
  // 9. MAXIMUM REPLAN LIMIT
  // ============================================================

  if (
    verificationDecision.failed &&
    replanCount >= MAX_REPLANS &&
    scenario === "VERIFICATION_FAILURE"||
    scenario === "VERIFICATION_ALWAYS_FAIL"
  ) {
    console.log(
      "\n🚨 Maximum re-plan attempts reached."
    );

    console.log(
      "→ Escalating to Human Support."
    );

    resolutionOutput = `
Resolution Status: ESCALATED
Action: ESCALATE
Reason: Maximum automated resolution attempts were unsuccessful.
`;

    verificationOutput = `
Verification Status: ESCALATED
Resolution Valid: No
Issue Resolved: No
Pending Actions: Human support required.
Escalation Required: Yes
Reason: Automated resolution failed after ${MAX_REPLANS} attempts.
Next Agent: Communication Agent
`;

    verificationDecision = {
      verified: false,
      failed: false,
      escalated: true,
    };
  }

  // ============================================================
  // FINAL VERIFICATION DECISION
  // ============================================================

  console.log(
    "\nFinal Verification Decision:"
  );

  console.log(verificationDecision);

  // ============================================================
  // 10. COMMUNICATION
  // ============================================================

  console.log(
    "\n▶ Running Communication Agent..."
  );

  let communicationOutput: string;

  if (MOCK_MODE) {

    /*
     * IMPORTANT:
     *
     * Communication is based on the FINAL workflow state,
     * not the original scenario.
     *
     * Priority:
     * 1. VERIFIED
     * 2. ESCALATED
     * 3. MISSING INFORMATION
     * 4. HUMAN APPROVAL
     */

    if (verificationDecision.verified) {
      communicationOutput =
        await mockCommunicationNormal();

    } else if (verificationDecision.escalated) {
      communicationOutput =
        await mockCommunicationEscalation();

    } else if (
      scenario === "MISSING_INFORMATION"
    ) {
      communicationOutput =
        await mockCommunicationMissingInformation();

    } else if (
      scenario === "HUMAN_APPROVAL"
    ) {
      communicationOutput =
        await mockCommunicationHumanApproval();

    } else {
      communicationOutput =
        await mockCommunicationEscalation();
    }

  } else {

    const communicationPrompt = `
Customer Issue:
${customerQuery}

Resolution Result:
${resolutionOutput}

Final Verification Result:
${verificationOutput}

Final Verification Decision:
${JSON.stringify(verificationDecision)}

Provide the final customer-facing response.

Rules:
- If the issue is verified, tell the customer it has been resolved.
- If human support is required, tell the customer the case has been escalated.
- If information is missing, ask the customer for it.
- If approval is required, tell the customer that approval is pending.
- Never claim that an action was completed unless verification confirms it.
- Do not expose internal agent reasoning.
`;

    const result = await run(
      communicationAgent,
      communicationPrompt
    );

    communicationOutput =
      finalOutputText(result);
  }

  console.log(
    "\nFINAL RESPONSE:"
  );

  console.log(communicationOutput);

  console.log(
    "\n✓ Communication completed"
  );

  // ============================================================
  // WORKFLOW COMPLETE
  // ============================================================

  console.log(
    "\n=============================="
  );

  console.log(
    "       WORKFLOW COMPLETE"
  );

  console.log(
    "=============================="
  );

  return {
    intakeOutput,
    classificationOutput,
    investigationOutput,
    policyOutput,
    resolutionOutput,
    verificationOutput,
    communicationOutput,
  };
}