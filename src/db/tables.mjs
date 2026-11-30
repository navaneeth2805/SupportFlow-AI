export const tables = {
  "Workspace": {},
  "User": {},
  "WorkspaceMember": {
    "workspaceId": "Workspace",
    "userId": "User"
  },
  "Session": {
    "workspaceId": "Workspace",
    "userId": "User"
  },
  "Team": {
    "workspaceId": "Workspace"
  },
  "Customer": {
    "workspaceId": "Workspace"
  },
  "Ticket": {
    "workspaceId": "Workspace",
    "customerId": "Customer"
  },
  "TicketMessage": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "TicketInteraction": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "InternalNote": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket?"
  },
  "KnowledgeArticle": {
    "workspaceId": "Workspace"
  },
  "KnowledgeArticleVersion": {
    "workspaceId": "Workspace",
    "articleId": "KnowledgeArticle"
  },
  "KnowledgePassage": {
    "workspaceId": "Workspace",
    "articleId": "KnowledgeArticle"
  },
  "Classification": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "AIResponse": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "Escalation": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "EmailLog": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "Integration": {
    "workspaceId": "Workspace"
  },
  "AutomationRule": {
    "workspaceId": "Workspace"
  },
  "AutomationExecution": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket",
    "ruleId": "AutomationRule"
  },
  "AnalyticsEvent": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket?"
  },
  "ErrorLog": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket?"
  },
  "AuditLog": {
    "workspaceId": "Workspace"
  },
  "CustomerFeedback": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "Notification": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket?"
  },
  "Job": {
    "workspaceId": "Workspace",
    "ticketId": "Ticket"
  },
  "WebhookConfiguration": {
    "workspaceId": "Workspace"
  },
  "ChatWidgetConfiguration": {
    "workspaceId": "Workspace"
  },
  "Agent": {
    "workspaceId": "Workspace",
    "userId": "User"
  }
};

