# Autonomous Support Resolution Agent

An agentic AI customer support system that autonomously understands customer issues, investigates relevant information, evaluates policy, plans a resolution, executes approved actions, verifies the result, and communicates the final outcome to the customer.

## Overview

Traditional customer support systems often require multiple manual steps:

- Understanding the customer's issue
- Finding relevant customer/order information
- Checking policies
- Deciding the appropriate resolution
- Executing the resolution
- Verifying whether the issue was actually resolved
- Communicating the result

This project automates this workflow using multiple specialized AI agents coordinated by an **Orchestrator**.

The system is designed around a controlled agent workflow where each agent has a specific responsibility and cannot arbitrarily perform actions outside its role.

---

## Architecture

<img width="1536" height="1024" alt="image" src="https://github.com/user-attachments/assets/5fbe13ec-0319-43e4-a504-a5b1a5bc463f" />


```text
                         Customer Query
                              │
                              ▼
                       ┌──────────────┐
                       │ Intake Agent │
                       └──────┬───────┘
                              ▼
                  ┌──────────────────────┐
                  │ Classification Agent │
                  └──────────┬───────────┘
                             ▼
                  ┌──────────────────────┐
                  │ Investigation Agent  │
                  └──────────┬───────────┘
                             ▼
                     ┌──────────────┐
                     │ Policy Agent │
                     └──────┬───────┘
                            ▼
                  ┌──────────────────┐
                  │ Resolution Agent │
                  └────────┬─────────┘
                           ▼
                  ┌──────────────────┐
                  │  Execution Agent │
                  └────────┬─────────┘
                           ▼
                  ┌──────────────────┐
                  │ Verification     │
                  │ Agent            │
                  └────────┬─────────┘
                           ▼
                  ┌──────────────────┐
                  │ Communication    │
                  │ Agent            │
                  └────────┬─────────┘
                           ▼
                         Customer
```

The **Orchestrator** controls the complete workflow, conditional routing, retries, re-planning, and escalation.

---

## Agent Workflow

```text
Customer Query
      ↓
Intake
      ↓
Classification
      ↓
Investigation
      ↓
Policy Verification
      ↓
Resolution Planning
      ↓
Execution
      ↓
Verification
      ↓
Communication
      ↓
Customer
```

If verification fails, the Orchestrator can re-plan and retry the resolution workflow.

```text
Verification Failed
        ↓
   Re-planning
        ↓
Resolution
        ↓
Execution
        ↓
Verification
        ↓
   Success
```

The system allows a maximum of **2 re-planning attempts**.

If the issue still cannot be resolved:

```text
Maximum Retries Reached
          ↓
    Human Escalation
```

---

## Agents

### 1. Intake Agent

Responsible for understanding the customer's message.

Responsibilities:

- Understand the customer issue
- Extract important information
- Summarize the problem
- Prepare information for downstream agents

The Intake Agent does not solve the issue.

---

### 2. Classification Agent

Determines the nature and priority of the issue.

It identifies:

- Issue category
- Priority
- Urgency
- Investigation requirement
- Next specialized agent

Supported categories include:

```text
Order
Delivery
Payment
Refund
Return
Product
Technical
Account
Other
```

---

### 3. Investigation Agent

Investigates the issue using available tools.

Responsibilities:

- Retrieve customer information
- Retrieve order information
- Check order status
- Check payment status
- Check delivery status
- Identify missing information
- Produce factual investigation findings

The Investigation Agent must not fabricate customer or order information.

---

### 4. Policy Agent

Determines whether the issue can proceed according to the available policy decision.

It evaluates:

- Eligibility
- Missing information
- Approval requirements
- Allowed actions
- Escalation requirements

Example:

```text
Policy Status: APPROVED
Allowed Action: RESOLVE_DELIVERY_DELAY
Approval Required: No
```

---

### 5. Resolution Agent

Creates a resolution plan based on:

- Customer issue
- Classification
- Investigation
- Policy decision

Supported actions:

```text
RESOLVE_DELIVERY_DELAY
CREATE_SUPPORT_TICKET
REQUEST_REFUND
REQUEST_REPLACEMENT
REQUEST_INFORMATION
ESCALATE
```

The Resolution Agent does **not execute actions**.

It only decides what should happen.

---

### 6. Execution Agent

Responsible for executing the approved action.

For example:

```text
Approved Action:
RESOLVE_DELIVERY_DELAY
```

The Execution Agent calls the appropriate tool.

The tool result is treated as authoritative evidence of execution.

The Execution Agent must not simulate successful execution.

---

### 7. Verification Agent

Verifies whether the execution successfully resolved the customer's issue.

It checks:

- Execution status
- Resolution validity
- Whether the original issue was resolved
- Pending actions
- Escalation requirement

Example:

```text
Verification Status: VERIFIED
Resolution Valid: Yes
Issue Resolved: Yes
Escalation Required: No
```

The Verification Agent does not execute actions.

---

### 8. Communication Agent

Communicates the final verified result to the customer.

It follows the Verification Agent as the final authority.

It does not expose:

- Internal agent names
- Internal reasoning
- System architecture
- Prompts
- Policy implementation
- Technical details

---

# Tools

The system currently contains the following tools.

## Customer Tool

Retrieves authenticated customer information.

Example information:

```text
Customer ID
Name
Email
Account Status
```

---

## Order Tool

Retrieves customer orders.

It provides information such as:

```text
Order ID
Product
Amount
Payment Status
Order Status
Delivery Status
Expected Delivery
```

---

## Ticket Tool

Creates support tickets for customer issues.

Example:

```text
Ticket ID
Customer ID
Issue
Category
Priority
Status
```

---

## Resolution Tool

Provides executable resolution operations.

Currently implemented:

```text
resolve_delivery_delay
```

The tool validates:

- Customer identity
- Order existence
- Customer/order ownership
- Delivery status

Only a valid delayed order can be resolved.

---

# Security and Safety Design

The system separates **decision-making** from **execution**.

For example:

```text
Resolution Agent
      │
      │ decides
      ▼
RESOLVE_DELIVERY_DELAY
      │
      ▼
Execution Agent
      │
      │ executes
      ▼
Resolution Tool
```

The Resolution Agent cannot directly modify order data.

The Execution Agent only performs an approved action.

The resolution tool validates customer identity and order ownership before executing the operation.

This reduces the risk of unauthorized actions.

---

# Conditional Routing

The Orchestrator handles terminal cases before starting unnecessary retries.

### Missing Information

```text
Policy
  ↓
Missing Information
  ↓
Customer Clarification
  ↓
Communication
```

### Human Approval

```text
Policy
  ↓
Approval Required
  ↓
Human Approval
  ↓
Communication
```

### Escalation

```text
Policy
  ↓
Escalation Required
  ↓
Human Support
  ↓
Communication
```

### Successful Resolution

```text
Policy
  ↓
Resolution
  ↓
Execution
  ↓
Verification
  ↓
Communication
```

---

# Re-planning

The system supports automatic re-planning when verification fails.

Maximum attempts:

```text
MAX_REPLANS = 2
```

Example:

```text
Initial Resolution
       ↓
Execution
       ↓
Verification FAILED
       ↓
Re-plan #1
       ↓
Resolution
       ↓
Execution
       ↓
Verification FAILED
       ↓
Re-plan #2
       ↓
Resolution
       ↓
Execution
       ↓
Verification FAILED
       ↓
Human Escalation
```

The retry process includes:

```text
Resolution
   ↓
Execution
   ↓
Verification
```

rather than retrying only one agent.

---

# Test Scenarios

The project supports multiple mock scenarios.

## Normal

Input:

```text
My delivery is delayed.
```

Expected:

```text
Resolution
      ↓
Execution SUCCESS
      ↓
Verification VERIFIED
      ↓
Communication
```

---

## Missing Information

Input:

```text
I don't know my order number
```

Expected:

```text
Missing Information
        ↓
Customer Clarification
```

No unnecessary re-planning is performed.

---

## Human Approval

Input:

```text
I want a refund
```

Expected:

```text
Approval Required
       ↓
Human Approval
```

---

## Escalation

Input:

```text
Please escalate to human support
```

Expected:

```text
Human Support
```

---

## Verification Failure

Input:

```text
verification failure
```

Expected:

```text
Resolution
   ↓
Execution
   ↓
Verification FAILED
   ↓
Re-planning
   ↓
Retry
   ↓
Verification VERIFIED
```

---

## Maximum Retry Failure

Input:

```text
always fail
```

Expected:

```text
Verification FAILED
      ↓
Re-plan #1
      ↓
Verification FAILED
      ↓
Re-plan #2
      ↓
Verification FAILED
      ↓
Human Escalation
```

---

# Project Structure

```text
autonomous-support-agent/
│
├── src/
│   │
│   ├── agents/
│   │   ├── classification.agent.ts
│   │   ├── communication.agent.ts
│   │   ├── execution.agent.ts
│   │   ├── intake.agent.ts
│   │   ├── investigation.agent.ts
│   │   ├── mockAgents.ts
│   │   ├── orchestrator.ts
│   │   ├── policy.agent.ts
│   │   ├── resolution.agent.ts
│   │   └── verification.agent.ts
│   │
│   ├── tools/
│   │   ├── customer.tool.ts
│   │   ├── order.tool.ts
│   │   ├── resolution.tool.ts
│   │   └── ticket.tool.ts
│   │
│   ├── types/
│   │   └── context.ts
│   │
│   └── index.ts
│
├── .env
├── package.json
└── README.md
```

---

# Tech Stack

- TypeScript
- Node.js
- OpenAI Agents SDK
- OpenRouter
- Zod
- dotenv

The project supports both:

```text
MOCK_MODE=true
```

and:

```text
MOCK_MODE=false
```

Mock mode allows the complete workflow to be tested without consuming LLM API requests.

---

# Environment Variables

Create a `.env` file:

```env
OPENROUTER_API_KEY=your_openrouter_api_key
MOCK_MODE=true
```

For mock testing:

```env
MOCK_MODE=true
```

For LLM-powered execution:

```env
MOCK_MODE=false
```

Never commit API keys to GitHub.

---

# Installation

Clone the repository and install dependencies:

```bash
npm install
```

---

# TypeScript Check

Before running the application:

```bash
npx tsc --noEmit
```

---

# Run the Application

```bash
npm run dev
```

Example output:

```text
AUTONOMOUS SUPPORT AGENT

Mode: MOCK
Scenario: NORMAL

Running Intake Agent...
Running Classification Agent...
Running Investigation Agent...
Running Policy Agent...
Running Resolution Agent...
Running Execution Agent...
Running Verification Agent...
Running Communication Agent...

WORKFLOW COMPLETE
```

---

# Example Final Response

For a successfully resolved delivery issue:

```text
Your delivery issue has been successfully processed.
No further action is required from you.
```

---

# Current Status

The current implementation successfully demonstrates:

- Multi-agent orchestration
- Specialized agent responsibilities
- Conditional routing
- Tool-based investigation
- Real tool execution
- Execution verification
- Automatic re-planning
- Maximum retry handling
- Human approval routing
- Human escalation
- Missing-information handling
- Customer-facing communication
- Mock-mode testing
- TypeScript compilation

---

# Future Improvements

Possible future improvements include:

- Persistent database integration
- Real order management APIs
- Real ticketing system integration
- Authentication and authorization
- Human approval dashboard
- Observability and tracing
- Agent execution history
- More specialized support agents
- Production-grade retry policies
- Rate-limit handling
- Evaluation and monitoring framework
- Web-based customer support interface
- Real-time notifications

---

## Project Goal

The long-term goal is to build a reliable autonomous customer support system where AI agents can understand, investigate, decide, execute, verify, and communicate support resolutions while maintaining clear boundaries between reasoning and real-world actions.



