import { db } from '../../db/store.js';
import type { User, Workspace } from '../../db/types.js';
import { newId } from '../../lib/crypto.js';

function at(daysFromNow: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

/**
 * Every new account gets a small sample workspace. Demo connections read and
 * write this data, so the whole app can be tried before any real account is linked.
 */
export function seedWorkspace(user: User) {
  const me = user.email;
  const ws: Workspace = {
    userId: user.id,
    mail: [
      { id: newId('mail'), from: 'Anaya Rao <anaya@northwind.example>', to: me, subject: 'Q4 roadmap review moved to Thursday', body: 'Hi! Could we push the roadmap review to Thursday 3 PM? I also attached the draft deck in Drive (Roadmap Q4). Let me know if that works.', date: at(0, 8, 12), unread: true, folder: 'inbox' },
      { id: newId('mail'), from: 'Billing <billing@cloudhost.example>', to: me, subject: 'Your November invoice is ready', body: 'Your invoice for November is 42.10 USD. It will be charged on the 3rd.', date: at(-1, 17, 40), unread: true, folder: 'inbox' },
      { id: newId('mail'), from: 'Kabir Sen <kabir@studio.example>', to: me, subject: 'Logo files for the launch', body: 'Sharing the final logo files. The SVG is the one to use on the website. Can you confirm by Friday?', date: at(-1, 11, 5), unread: false, folder: 'inbox' },
      { id: newId('mail'), from: 'Meera (Family) <meera@home.example>', to: me, subject: 'Dinner on Sunday?', body: 'Mom is making biryani on Sunday. 7 PM at our place. Bring the board game!', date: at(-2, 20, 30), unread: true, folder: 'inbox' },
    ],
    events: [
      { id: newId('evt'), title: 'Stand-up', start: at(1, 9, 30), end: at(1, 9, 45), attendees: ['team@northwind.example'], location: 'Video call' },
      { id: newId('evt'), title: 'Design critique with Kabir', start: at(1, 14), end: at(1, 15), attendees: ['kabir@studio.example'] },
      { id: newId('evt'), title: 'Roadmap review', start: at(3, 15), end: at(3, 16), attendees: ['anaya@northwind.example'], location: 'Room 4B' },
      { id: newId('evt'), title: 'Gym', start: at(0, 18, 30), end: at(0, 19, 30), attendees: [] },
    ],
    files: [
      { id: newId('file'), name: 'Roadmap Q4', kind: 'slides', modified: at(-1, 10), content: 'Q4 goals: launch the mobile app, cut onboarding time in half, open two new regions.' },
      { id: newId('file'), name: 'Budget 2027', kind: 'sheet', modified: at(-4, 16), content: 'Marketing 120k, Engineering 480k, Ops 90k. Total 690k.' },
      { id: newId('file'), name: 'Launch checklist', kind: 'doc', modified: at(-2, 12), content: '1. Final logo. 2. Pricing page copy. 3. Press note. 4. Support macros.' },
      { id: newId('file'), name: 'Lease agreement', kind: 'pdf', modified: at(-30, 9), content: 'Rent is due on the 5th of every month. Notice period is two months.' },
    ],
    tasks: [
      { id: newId('task'), title: 'Reply to Anaya about the review', due: at(0, 17), done: false },
      { id: newId('task'), title: 'Pay cloud invoice', due: at(3, 12), done: false },
      { id: newId('task'), title: 'Book dentist', done: true },
    ],
    channels: [
      { id: newId('chn'), name: 'launch', messages: [
        { from: 'Kabir', text: 'Logo is final, files are in Drive.', at: at(-1, 11) },
        { from: 'Anaya', text: 'Can someone own the press note?', at: at(0, 9) },
      ] },
      { id: newId('chn'), name: 'random', messages: [{ from: 'Dev', text: 'Chai at 4?', at: at(0, 10) }] },
    ],
  };
  db.data.workspaces = db.data.workspaces.filter((w) => w.userId !== user.id);
  db.data.workspaces.push(ws);
  db.save();
}

export function workspaceFor(userId: string): Workspace {
  let ws = db.data.workspaces.find((w) => w.userId === userId);
  if (!ws) {
    const user = db.data.users.find((u) => u.id === userId);
    if (!user) throw new Error('No such user');
    seedWorkspace(user);
    ws = db.data.workspaces.find((w) => w.userId === userId)!;
  }
  return ws;
}
