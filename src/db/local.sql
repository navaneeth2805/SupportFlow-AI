CREATE TABLE "Workspace" (
  "id" TEXT PRIMARY KEY,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("key")
);

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("key")
);

CREATE TABLE "WorkspaceMember" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_WorkspaceMember_workspaceId" ON "WorkspaceMember"("workspaceId");
CREATE INDEX "idx_WorkspaceMember_userId" ON "WorkspaceMember"("userId");

CREATE TABLE "Session" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Session_workspaceId" ON "Session"("workspaceId");
CREATE INDEX "idx_Session_userId" ON "Session"("userId");

CREATE TABLE "Team" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Team_workspaceId" ON "Team"("workspaceId");

CREATE TABLE "Customer" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Customer_workspaceId" ON "Customer"("workspaceId");

CREATE TABLE "Ticket" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Ticket_workspaceId" ON "Ticket"("workspaceId");
CREATE INDEX "idx_Ticket_customerId" ON "Ticket"("customerId");

CREATE TABLE "TicketMessage" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_TicketMessage_workspaceId" ON "TicketMessage"("workspaceId");
CREATE INDEX "idx_TicketMessage_ticketId" ON "TicketMessage"("ticketId");

CREATE TABLE "TicketInteraction" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_TicketInteraction_workspaceId" ON "TicketInteraction"("workspaceId");
CREATE INDEX "idx_TicketInteraction_ticketId" ON "TicketInteraction"("ticketId");

CREATE TABLE "InternalNote" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_InternalNote_workspaceId" ON "InternalNote"("workspaceId");
CREATE INDEX "idx_InternalNote_ticketId" ON "InternalNote"("ticketId");

CREATE TABLE "KnowledgeArticle" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_KnowledgeArticle_workspaceId" ON "KnowledgeArticle"("workspaceId");

CREATE TABLE "KnowledgeArticleVersion" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "articleId" TEXT NOT NULL REFERENCES "KnowledgeArticle"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_KnowledgeArticleVersion_workspaceId" ON "KnowledgeArticleVersion"("workspaceId");
CREATE INDEX "idx_KnowledgeArticleVersion_articleId" ON "KnowledgeArticleVersion"("articleId");

CREATE TABLE "KnowledgePassage" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "articleId" TEXT NOT NULL REFERENCES "KnowledgeArticle"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_KnowledgePassage_workspaceId" ON "KnowledgePassage"("workspaceId");
CREATE INDEX "idx_KnowledgePassage_articleId" ON "KnowledgePassage"("articleId");

CREATE TABLE "Classification" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_Classification_workspaceId" ON "Classification"("workspaceId");
CREATE INDEX "idx_Classification_ticketId" ON "Classification"("ticketId");

CREATE TABLE "AIResponse" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_AIResponse_workspaceId" ON "AIResponse"("workspaceId");
CREATE INDEX "idx_AIResponse_ticketId" ON "AIResponse"("ticketId");

CREATE TABLE "Escalation" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_Escalation_workspaceId" ON "Escalation"("workspaceId");
CREATE INDEX "idx_Escalation_ticketId" ON "Escalation"("ticketId");

CREATE TABLE "EmailLog" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_EmailLog_workspaceId" ON "EmailLog"("workspaceId");
CREATE INDEX "idx_EmailLog_ticketId" ON "EmailLog"("ticketId");

CREATE TABLE "Integration" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Integration_workspaceId" ON "Integration"("workspaceId");

CREATE TABLE "AutomationRule" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_AutomationRule_workspaceId" ON "AutomationRule"("workspaceId");

CREATE TABLE "AutomationExecution" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "ruleId" TEXT NOT NULL REFERENCES "AutomationRule"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_AutomationExecution_workspaceId" ON "AutomationExecution"("workspaceId");
CREATE INDEX "idx_AutomationExecution_ticketId" ON "AutomationExecution"("ticketId");
CREATE INDEX "idx_AutomationExecution_ruleId" ON "AutomationExecution"("ruleId");

CREATE TABLE "AnalyticsEvent" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_AnalyticsEvent_workspaceId" ON "AnalyticsEvent"("workspaceId");
CREATE INDEX "idx_AnalyticsEvent_ticketId" ON "AnalyticsEvent"("ticketId");

CREATE TABLE "ErrorLog" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_ErrorLog_workspaceId" ON "ErrorLog"("workspaceId");
CREATE INDEX "idx_ErrorLog_ticketId" ON "ErrorLog"("ticketId");

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_AuditLog_workspaceId" ON "AuditLog"("workspaceId");

CREATE TABLE "CustomerFeedback" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_CustomerFeedback_workspaceId" ON "CustomerFeedback"("workspaceId");
CREATE INDEX "idx_CustomerFeedback_ticketId" ON "CustomerFeedback"("ticketId");

CREATE TABLE "Notification" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL
);
CREATE INDEX "idx_Notification_workspaceId" ON "Notification"("workspaceId");
CREATE INDEX "idx_Notification_ticketId" ON "Notification"("ticketId");

CREATE TABLE "Job" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "ticketId" TEXT NOT NULL REFERENCES "Ticket"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Job_workspaceId" ON "Job"("workspaceId");
CREATE INDEX "idx_Job_ticketId" ON "Job"("ticketId");

CREATE TABLE "WebhookConfiguration" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_WebhookConfiguration_workspaceId" ON "WebhookConfiguration"("workspaceId");

CREATE TABLE "ChatWidgetConfiguration" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_ChatWidgetConfiguration_workspaceId" ON "ChatWidgetConfiguration"("workspaceId");

CREATE TABLE "Agent" (
  "id" TEXT PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "data" TEXT NOT NULL,
  "createdAt" TEXT NOT NULL,
  "updatedAt" TEXT NOT NULL,
  UNIQUE ("workspaceId", "key")
);
CREATE INDEX "idx_Agent_workspaceId" ON "Agent"("workspaceId");
CREATE INDEX "idx_Agent_userId" ON "Agent"("userId");
