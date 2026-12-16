import { addTasks, deleteTask, getDay, manageOrg, updateTask, type TaskArgs } from './store';

const taskProps = {
  title: { type: 'string', description: 'Short task name' },
  area: { type: 'string', enum: ['work', 'study', 'freelance', 'personal', '2ta'], description: '2ta is time with his fiancée' },
  company_or_client: { type: ['string', 'null'], description: 'Company name for work, client name for freelance. New names are created.' },
  day: { type: ['string', 'null'], description: '"today", "tomorrow" or YYYY-MM-DD. null = not planned on a day yet.' },
  start: { type: ['string', 'null'], description: 'Start time, 24h "HH:MM" Damascus time. null = no fixed time (flows in its prayer block).' },
  after_prayer: { type: ['string', 'null'], enum: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', null], description: 'Which between-prayers block. Worked out from start when omitted.' },
  minutes: { type: 'integer', minimum: 5, maximum: 720, description: 'Planned length, default 30' },
  priority: { type: 'integer', enum: [1, 2, 3], description: '1 high, 2 normal, 3 low' },
  reminder: { type: 'boolean', description: 'Phone notification when it starts (default true)' },
  due: { type: ['string', 'null'], description: 'Deadline: "today", "tomorrow" or YYYY-MM-DD' },
} as const;

export const TOOLS = [
  {
    name: 'get_day',
    description: "Read Discipliner: today's (or another day's) prayer times, companies and clients, the tasks planned for that day and every other open task, with their ids. Call this first before planning or changing anything.",
    inputSchema: { type: 'object', properties: { day: { type: 'string', description: '"today" (default), "tomorrow" or YYYY-MM-DD' } }, additionalProperties: false },
    annotations: { readOnlyHint: true, title: 'Read my day' },
  },
  {
    name: 'add_tasks',
    description: 'Add one or more tasks to Discipliner. Use after the user agrees to a plan.',
    inputSchema: {
      type: 'object',
      properties: { tasks: { type: 'array', minItems: 1, items: { type: 'object', properties: taskProps, required: ['title', 'area'], additionalProperties: false } } },
      required: ['tasks'],
      additionalProperties: false,
    },
    annotations: { title: 'Add tasks' },
  },
  {
    name: 'update_task',
    description: 'Change a task: rename, move to another day or time, change length, priority or reminder, or mark it done / not done. Only send the fields that change. Setting day or start re-places it; send start null to remove a fixed time.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Task id from get_day' }, ...taskProps, done: { type: 'boolean' } },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: { title: 'Update a task' },
  },
  {
    name: 'delete_task',
    description: 'Delete a task for good. Confirm with the user first.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    annotations: { destructiveHint: true, title: 'Delete a task' },
  },
  {
    name: 'manage_company_or_client',
    description: 'Add or rename a company (area work) or client (area freelance).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'rename'] },
        area: { type: 'string', enum: ['work', 'freelance'] },
        name: { type: 'string' },
        new_name: { type: 'string' },
      },
      required: ['action', 'area', 'name'],
      additionalProperties: false,
    },
    annotations: { title: 'Companies and clients' },
  },
];

export const INSTRUCTIONS = `Discipliner is Ahmad's personal planner (Damascus time). His day is split into blocks between the five prayers (Fajr, Dhuhr, Asr, Maghrib, Isha); leave about 15 minutes free after each prayer time and don't put tasks across a prayer time. Areas: work (by company), study, freelance (by client), personal, and 2ta (his fiancée; always write it as "2ta 🧸🧡" when talking to him).
To plan: call get_day, ask what he has going on if it isn't clear, propose a realistic plan (high priority and due-soon first, not more than about 80% of free time), and add it with add_tasks once he agrees. Give start times when he names them or when timing matters. Use the ids from get_day to move, finish or delete tasks. New tasks reach his phone the next time the app syncs.`;

export async function callTool(db: D1Database, name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'get_day':
      return getDay(db, args.day as string | undefined);
    case 'add_tasks':
      return addTasks(db, args.tasks as TaskArgs[]);
    case 'update_task': {
      const { id, ...rest } = args;
      return updateTask(db, String(id), rest as TaskArgs);
    }
    case 'delete_task':
      return deleteTask(db, String(args.id));
    case 'manage_company_or_client':
      return manageOrg(db, args as { action: string; area: string; name: string; new_name?: string });
    default:
      throw new Error(`Unknown tool ${name}`);
  }
}
