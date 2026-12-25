## System Architecture

```mermaid
flowchart TD

    Customer([Customer])
    Admin([Human Support Representative])

    subgraph Frontend["Presentation Layer"]
        UI["Next.js Frontend"]
        Portal["Customer Portal"]
        Dashboard["Support Dashboard"]
        UI --- Portal
        UI --- Dashboard
    end

    subgraph Gateway["API Layer"]
        API["FastAPI Gateway"]
        Auth["Authentication and Authorization"]
        API --- Auth
    end

    subgraph Core["Agentic AI Layer - TypeScript Agents SDK"]
        ORC["Central Orchestrator"]
        State["Workflow and State Manager"]

        ORC --- State

        Intake["Intake Agent"]
        Classification["Classification Agent"]
        CustomerAgent["Customer Agent"]
        OrderAgent["Order Agent"]
        Investigation["Investigation Agent"]
        Knowledge["Knowledge Agent"]
        Policy["Policy Agent"]
        Resolution["Resolution Agent"]

        ORC --> Intake
        Intake --> Classification
        Classification --> CustomerAgent
        CustomerAgent --> OrderAgent
        OrderAgent --> Investigation
        Investigation --> Knowledge
        Knowledge --> Policy
        Policy --> Resolution
    end

    subgraph Data["Data and Knowledge Layer"]
        CustomerDB[("Customer Database")]
        OrderDB[("Order Database")]
        TicketDB[("Support Ticket Database")]
        KB[("Knowledge Base")]
        VectorDB[("Vector Database / RAG")]
        HistoryDB[("Conversation History")]
        AuditDB[("Audit Logs")]
        PolicyDB[("Company Policies")]
    end

    subgraph Decision["Resolution and Authorization Layer"]
        Route{"Resolution Decision"}

        Execute["Execution Agent"]
        Approval["Human Approval"]
        Human["Human Support"]
        Clarification["Request More Information"]
        Verify["Verification Agent"]
        Success{"Execution Verified?"}
        Retry{"Retry or Alternative Available?"}
    end

    subgraph Communication["Communication Layer"]
        Verified["VERIFIED"]
        ExecutionFailed["EXECUTION_FAILED"]
        Escalated["ESCALATED"]
        Failed["FAILED"]

        Comm["Communication Agent"]
        Response["Customer-Facing Response"]

        Verified --> Comm
        ExecutionFailed --> Comm
        Escalated --> Comm
        Failed --> Comm
        Comm --> Response
    end

    Gemini["Gemini LLM API"]
    Tools["Authorized Business APIs"]

    Customer --> Portal
    Admin --> Dashboard

    UI --> API
    API --> ORC
    ORC <-->|"Model inference"| Gemini

    CustomerAgent --> CustomerDB
    OrderAgent --> OrderDB
    Investigation --> TicketDB
    Investigation --> HistoryDB
    Knowledge --> KB
    Knowledge --> VectorDB
    Policy --> PolicyDB

    Resolution --> Route

    Route -->|"Authorized action"| Execute
    Route -->|"Approval required"| Approval
    Route -->|"Complex case"| Human
    Route -->|"Missing information"| Clarification
    Route -->|"No valid resolution"| Failed

    Clarification --> Portal

    Approval -->|"Approved"| Execute
    Approval -->|"Rejected"| Resolution
    Admin <-->|"Review"| Approval
    Admin <-->|"Handle case"| Human

    Execute <-->|"Perform authorized action"| Tools
    Execute --> Verify
    Verify --> Success

    Success -->|"Yes"| Verified
    Success -->|"No"| Retry

    Retry -->|"Yes"| ORC
    Retry -->|"No"| ExecutionFailed

    Human -->|"Escalation confirmed"| Escalated

    State --> HistoryDB
    State --> AuditDB
    Execute --> AuditDB
    Verify --> AuditDB

    Response --> API
    API --> Portal

    classDef frontend fill:#DBEAFE,stroke:#2563EB,color:#172554
    classDef gateway fill:#CCFBF1,stroke:#0D9488,color:#134E4A
    classDef agent fill:#EDE9FE,stroke:#7C3AED,color:#2E1065
    classDef database fill:#FEF3C7,stroke:#D97706,color:#451A03
    classDef decision fill:#FFEDD5,stroke:#EA580C,color:#431407
    classDef success fill:#DCFCE7,stroke:#16A34A,color:#14532D
    classDef failure fill:#FEE2E2,stroke:#DC2626,color:#450A0A
    classDef human fill:#FCE7F3,stroke:#DB2777,color:#500724

    class UI,Portal,Dashboard frontend
    class API,Auth gateway
    class ORC,State,Intake,Classification,CustomerAgent,OrderAgent,Investigation,Knowledge,Policy,Resolution,Execute,Verify,Comm,Gemini agent
    class CustomerDB,OrderDB,TicketDB,KB,VectorDB,HistoryDB,AuditDB,PolicyDB database
    class Route,Success,Retry,Clarification decision
    class Verified,Response success
    class Failed,ExecutionFailed failure
    class Admin,Human,Approval,Escalated human
```
