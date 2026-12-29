export const HELP_TOPICS = [
  { id: 'getting-started', title: 'Getting Started', text: 'Learn the basics of using Avenor.' },
  { id: 'tasks', title: 'Tasks & Planning', text: 'Manage tasks, priorities, and planning.' },
  { id: 'budget', title: 'Budget & Purchases', text: 'Understand budgets, transactions, and purchases.' },
  { id: 'calendar', title: 'Events & Calendar', text: 'Organize events and manage your calendar.' },
  { id: 'assistant', title: 'AI Assistant', text: 'Learn how to use AI Assistant features.' },
  { id: 'account', title: 'Account & Settings', text: 'Manage your profile and account preferences.' },
];

export const FAQ_ITEMS = [
  {
    id: 'create-task',
    question: 'How do I create a new task?',
    answer: 'Open Task board and choose New task. Give the task a title, then add a due date, priority, or checklist as needed.',
    topics: ['getting-started', 'tasks'],
  },
  {
    id: 'calendar-events',
    question: 'How can I manage my calendar events?',
    answer: 'Open Calendar and select an event to see its details. Use the event editor to change the time, location, or reminder.',
    topics: ['getting-started', 'calendar'],
  },
  {
    id: 'view-budget',
    question: 'Where can I view my budget?',
    answer: 'Open Budget from the sidebar to review your balance, spending by category, and recent transactions.',
    topics: ['getting-started', 'budget'],
  },
  {
    id: 'account-preferences',
    question: 'How do I change my account preferences?',
    answer: 'Open Settings & help and stay on the Profile tab. Update your language and time zone under Account preferences, then choose Save Changes.',
    topics: ['account'],
  },
  {
    id: 'use-assistant',
    question: 'How can I use the AI Assistant?',
    answer: 'Open AI assistant from the sidebar and ask a question in plain language, for example about your tasks, events, or budget.',
    topics: ['assistant'],
  },
  {
    id: 'manage-notifications',
    question: 'How do I manage notifications?',
    answer: 'Open Settings & help and stay on the Profile tab. Use the switches under Notifications to choose which updates you receive, then choose Save Changes.',
    topics: ['account'],
  },
];