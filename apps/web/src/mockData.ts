// @ts-nocheck
import type { AgentWorkspace, Workspace, Thread } from './types';
import { nowIso } from './utils';

const today = new Date();
const isoDay = (offset: number, hour = 9, min = 0) => { const d = new Date(today); d.setDate(d.getDate()+offset); d.setHours(hour,min,0,0); return d.toISOString(); };
const dateOnly = (offset: number) => { const d = new Date(today); d.setDate(d.getDate()+offset); return d.toISOString().slice(0,10); };

export const initialWorkspace: Workspace = {
  mode: 'sample',
  profile: { name: 'Tapas', email: 'tapas@example.com' },
  drafts: [],
  mail: [
    { id:'m1', threadId:'t1', from:'maya@lincolnms.edu', sender:'Maya Chen', to:['tapas@example.com'], subject:'Aquarium trip permission slip', body:'Hi Tapas,\n\nPlease review and sign the attached permission slip for next Fridays aquarium trip. Let me know if you have any questions.\n\nBest,\nMaya', date: isoDay(0,8,42), unread:true, label:'inbox', attachments:['f1'] },
    { id:'m2', threadId:'t2', from:'alex@acme.co', sender:'Alex Rivera', to:['tapas@example.com'], subject:'Q2 planning notes', body:'Sharing the draft agenda for Q2 planning. Can you review before Thursday?', date: isoDay(-1,15,12), unread:false, label:'inbox', attachments:[] },
    { id:'m3', threadId:'t3', from:'support@service.io', sender:'Service Desk', to:['tapas@example.com'], subject:'Your receipt is ready', body:'Your monthly receipt is available in your account.', date: isoDay(-2,10,5), unread:false, label:'inbox', attachments:[] },
  ],
  events: [
    { id:'e1', calendarId:'primary', title:'Design review', start: isoDay(0,11,0), end: isoDay(0,12,0), allDay:false, timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone, location:'Room 3B', description:'Review homepage and onboarding flow.', attendees:['alex@acme.co'] },
    { id:'e2', calendarId:'primary', title:'Lunch with Sam', start: isoDay(0,13,0), end: isoDay(0,14,0), allDay:false, timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone, location:'Cafe Luna', description:'Catch up.', attendees:['sam@example.com'] },
    { id:'e3', calendarId:'primary', title:'Aquarium trip', start: `${dateOnly(5)}T09:00:00.000Z`, end: `${dateOnly(5)}T15:00:00.000Z`, allDay:false, timeZone:'America/Los_Angeles', location:'Monterey Bay Aquarium', description:'School trip.', attendees:[] },
  ],
  files: [
    { id:'f1', name:'Permission-Slip.pdf', mimeType:'application/pdf', size:245760, pageCount:2, url:'/sample-permission-slip.pdf', createdAt: isoDay(-1,9,0), source:'Mail attachment', fields:[{name:'student_name', value:'', type:'text'},{name:'guardian_name', value:'', type:'text'},{name:'emergency_phone', value:'', type:'text'},{name:'can_attend', value:'false', type:'checkbox'}] },
    { id:'f2', name:'Q2-Agenda.pdf', mimeType:'application/pdf', size:132000, pageCount:4, url:'/sample-agenda.pdf', createdAt: isoDay(-3,12,30), source:'Imported', fields:[] },
  ],
  browsers: [
    { id:'b1', title:'Monterey Bay Aquarium', url:'https://www.montereybayaquarium.org/visit', status:'active', updatedAt: isoDay(0,9,30), previewUrl:'' },
  ],
  actions: [
    { id:'a1', title:'Send reply to Maya Chen', kind:'email.send', data:{ to:['maya@lincolnms.edu'], cc:[], bcc:[], subject:'Re: Aquarium trip permission slip', body:'Hi Maya,\n\nSigned permission slip attached. Thanks!\n\nTapas', attachmentIds:['f1'] }, status:'awaiting_review', hash:'hash-a1', createdAt: isoDay(0,9,0), expiresAt: isoDay(1,9,0), account:'tapas@example.com' },
  ],
  activity: [
    { id:'act1', title:'Imported Permission-Slip.pdf', detail:'Saved from mail attachment.', date: isoDay(-1,9,1), status:'completed' },
    { id:'act2', title:'Checked aquarium website', detail:'Read visit details and exhibit pages.', date: isoDay(0,9,31), status:'completed' },
  ],
  connections: [
    { id:'google', name:'Google', status:'sample', account:'tapas@example.com', capabilities:['Read Gmail','Read calendar events','Read calendar list'] },
    { id:'computer', name:'Computer', status:'connected', capabilities:['Live desktop','Browser sessions'] },
  ],
  runtime: { provider:'sample', configured:true, openbotConfigured:false, richThreads:true, threads:'local' },
};

export const initialAgent: AgentWorkspace = {
  tasks: [
    { id:'task1', title:'Prepare aquarium trip', prompt:'Help me get ready for the aquarium trip', kind:'plan', status:'waiting_input', plan:[{id:'p1',title:'Find trip email',status:'succeeded',detail:'Found permission slip message.'},{id:'p2',title:'Review exhibit options',status:'running',detail:'Comparing hands-on exhibits.'},{id:'p3',title:'Prepare next steps',status:'pending'}], evidence:[{id:'ev1',kind:'mail',title:'Aquarium trip permission slip',excerpt:'Please review and sign the attached permission slip...'},{id:'ev2',kind:'web',title:'Rocky Shore',excerpt:'Bat-ray touch pool and hands-on experiences.',url:'https://www.montereybayaquarium.org/visit/exhibits/rocky-shore'}], input:{}, state:{}, createdAt: isoDay(0,9,0), updatedAt: isoDay(0,9,35), artifactIds:['art1'], suggestions:['Something hands-on'] },
  ],
  goals: [
    { id:'g1', title:'Build a three-month emergency fund', description:'Save steadily and review spending monthly.', category:'Finances', status:'active', milestones:[{id:'gm1',title:'Track monthly spending',done:true},{id:'gm2',title:'Save first $1,000',done:false},{id:'gm3',title:'Automate monthly transfer',done:false}], createdAt: isoDay(-20,8,0) },
  ],
  monitors: [
    { id:'mon1', taskId:'task1', title:'Aquarium ticket availability', url:'https://www.montereybayaquarium.org/visit', condition:'contains', value:'Tickets available', intervalMinutes:30, status:'active', nextCheckAt: isoDay(0,10,30), lastCheckedAt: isoDay(0,10,0), lastValue:'Tickets available for selected dates', checks:12 },
  ],
  ideas: [
    { id:'i1', title:'Turn the permission slip into a ready-to-send reply', reason:'The email includes a PDF attachment and asks for a signed response.', evidence:[{id:'ie1',kind:'mail',title:'Aquarium trip permission slip',excerpt:'Please review and sign the attached permission slip...'},{id:'ie2',kind:'file',title:'Permission-Slip.pdf',excerpt:'2-page form with signature fields.'}], prompt:'Fill the permission slip and draft a reply for my review.', kind:'document', input:{messageId:'m1'}, status:'new', createdAt: isoDay(0,9,5) },
    { id:'i2', title:'Plan spending around next months trip', reason:'Recent calendar and inbox signals suggest upcoming travel costs.', evidence:[{id:'ie3',kind:'web',title:'Travel budgeting',excerpt:'A simple plan can reduce last-minute spending.'}], prompt:'Create a simple savings plan for the upcoming trip.', kind:'plan', input:{}, status:'new', createdAt: isoDay(-1,11,0) },
  ],
  memories: [
    { id:'mem1', text:'I prefer morning meetings when possible.', source:'User added in Apps', createdAt: isoDay(-10,9,0) },
    { id:'mem2', text:'I like concise, actionable summaries.', source:'Inferred from chat', createdAt: isoDay(-5,14,0) },
  ],
  artifacts: [
    { id:'art1', taskId:'task1', kind:'comparison', title:'Aquarium exhibits comparison', summary:'Compared exhibits for a hands-on school trip.', data:{ presentation:'Rocky Shore is the most hands-on option.', highlights:['Rocky Shore includes a bat-ray touch pool','Kelp Forest is iconic and calm','Open Sea has large viewing windows'], sections:[{title:'Recommendation', items:['Pick Rocky Shore for hands-on learning']}], evidence:[{title:'Rocky Shore', url:'https://www.montereybayaquarium.org/visit/exhibits/rocky-shore'}] }, createdAt: isoDay(0,9,34) },
  ],
  notifications: [
    { id:'n1', taskId:'task1', title:'Aquarium options are ready', body:'I compared exhibits and highlighted the most hands-on choice.', createdAt: isoDay(0,9,36), read:false },
  ],
  identity: { name:'Volunteer Agent', tone:'warm', avatar:'bunny', showChatUpdates:true },
  worker: { running:true, lastTickAt: nowIso() },
};

export const initialThreads: Thread[] = [
  { id:'main', name:'Main chat', main:true, updatedAt: nowIso(), messages:[{ id:'a-welcome', role:'assistant', text:'Good morning. I can help you plan, work with your apps, and keep track of what matters. What would you like to do?' }] },
  { id:'side-1', name:'Trip planning', archived:false, updatedAt: isoDay(-1,10,0), messages:[{id:'s1', role:'user', text:'Help me plan the aquarium trip.'},{id:'s2', role:'assistant', text:'I can review the permission slip, check the calendar, and compare exhibits.'}] },
];


