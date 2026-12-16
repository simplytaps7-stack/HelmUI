// @ts-nocheck
import { useMemo, useState } from 'react';
import { useStore } from './store';
import { Btn, Card, Field } from './ui';
import type { UiCard } from './types';
import { runPointer } from './agentPointer';

function clamp(n:number,min:number,max:number){ return Math.max(min, Math.min(max,n)); }

export function UiCardView({ card, messageId }: { card: UiCard; messageId: string }) {
  const { chooseOption, sendMessage, threadId, decideAction, open, workspace, navigate, notify } = useStore();
  const [values, setValues] = useState<Record<string,string>>(card.kind==='form' ? (card.values||{}) : {});
  const [submitted, setSubmitted] = useState(false);

  if (card.kind === 'text') return <Card style={{padding:16}}><div style={{whiteSpace:'pre-wrap'}}>{card.text}</div></Card>;

  if (card.kind === 'choice') {
    const selected = (card as any).selectedId;
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div style={{fontWeight:600}}>{card.title}</div>
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>
        {card.options.map(o => <Btn key={o.id} small primary={!selected} disabled={!!selected} onClick={()=>void chooseOption(threadId,messageId,o.id)}>{o.label}</Btn>)}
      </div>
      {selected && <div className="small muted">Selected: {card.options.find(o=>o.id===selected)?.label || selected}</div>}
    </Card>;
  }

  if (card.kind === 'buttons') {
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      {card.title && <div style={{fontWeight:600}}>{card.title}</div>}
      <div className="row" style={{gap:8,flexWrap:'wrap'}}>
        {card.buttons.map(b => <Btn key={b.id} small primary={b.variant==='primary'} danger={b.variant==='danger'} onClick={()=>{ if ((b as any).openSection) (useStore.getState() as any).navigate?.((b as any).openSection); else sendMessage(b.prompt || b.label); }}>{b.label}</Btn>)}
      </div>
    </Card>;
  }

  if (card.kind === 'form') {
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div style={{fontWeight:600}}>{card.title}</div>
      {card.fields.map(f => <Field key={f.name} label={f.label} textarea={f.type==='textarea'} type={f.type==='textarea'?undefined:(f.type||'text')} value={values[f.name]||''} placeholder={f.placeholder} onChange={(e:any)=>setValues(v=>({...v,[f.name]:e.target.value}))} />)}
      <Btn primary small disabled={submitted} onClick={()=>{ setSubmitted(true); sendMessage(`Form submission: ${card.title}\n` + card.fields.map(f=>`- ${f.label}: ${values[f.name]||''}`).join('\n')); }}>{submitted ? 'Submitted' : (card.submitLabel||'Submit')}</Btn>
    </Card>;
  }

  if (card.kind === 'table') {
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      {card.title && <div style={{fontWeight:600}}>{card.title}</div>}
      <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}>
        <thead><tr>{card.columns.map(c=><th key={c} style={{textAlign:'left',padding:'6px 8px',borderBottom:'1px solid var(--line)'}}>{c}</th>)}</tr></thead>
        <tbody>{card.rows.map((r,i)=><tr key={i}>{r.map((cell,j)=><td key={j} style={{padding:'6px 8px',borderBottom:'1px solid var(--line-soft,var(--line))'}}>{String(cell ?? '')}</td>)}</tr>)}</tbody>
      </table></div>
    </Card>;
  }

  if (card.kind === 'chart') {
    const max = Math.max(1,...card.values);
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      {card.title && <div style={{fontWeight:600}}>{card.title}</div>}
      <div style={{display:'flex',alignItems:'end',gap:8,height:160}}>
        {card.values.map((v,i)=><div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:6}}>
          <div className="small muted">{v}</div>
          <div style={{width:'100%',maxWidth:42,height:`${Math.round((v/max)*110)}px`,background:'var(--accent)',borderRadius:8,opacity:.85}} />
          <div className="small muted" style={{textAlign:'center',wordBreak:'break-word'}}>{card.labels[i]||''}</div>
        </div>)}
      </div>
    </Card>;
  }

  if (card.kind === 'progress') {
    const max = card.max || 100; const pct = clamp((card.value/max)*100,0,100);
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:8}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title}</div><div className="small muted">{Math.round(pct)}%</div></div>
      <div style={{height:10,background:'var(--surface-2)',borderRadius:999,overflow:'hidden'}}><div style={{width:`${pct}%`,height:'100%',background:'var(--accent)'}} /></div>
      {(card.status||card.detail) && <div className="small muted">{[card.status, card.detail].filter(Boolean).join(' - ')}</div>}
      {Array.isArray(card.steps) && card.steps.length > 0 && <ol className="plan-steps">{card.steps.map((s: string, i: number) => <li key={i}>{s}</li>)}</ol>}
    </Card>;
  }

  if (card.kind === 'pointer') {
    const steps = Array.isArray(card.steps) ? card.steps : [];
    return <Card style={{padding:14,display:'flex',flexDirection:'column',gap:8}}>
      <div className="between"><div style={{fontWeight:600}}>Using the app for you</div><Btn small onClick={() => void runPointer(steps, { navigate, notify })}>Run again</Btn></div>
      <ol className="plan-steps">{steps.map((s: any, i: number) => <li key={i}>{s.action === 'open' ? `Open ${s.target}` : s.action === 'type' ? `Type into ${s.target}` : s.action === 'scroll' ? `Scroll ${s.target || 'down'}` : s.action === 'point' ? `Show ${s.target}` : `Click ${s.target}`}</li>)}</ol>
      <div className="small muted">Press Esc to stop. Approve, Deny, Send and Delete are always left to you.</div>
    </Card>;
  }

  if (card.kind === 'task') {
    if (card.taskId) {
      const t = workspace?.tasks?.find?.((x:any)=>x.id===card.taskId); // fallback
    }
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:8}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title || 'Task'}</div><span className="chip">{card.status || 'queued'}</span></div>
      {card.detail && <div className="muted">{card.detail}</div>}
      {card.taskId && <Btn small onClick={()=>open({type:'task', taskId: card.taskId})}>Open task</Btn>}
    </Card>;
  }

  if (card.kind === 'approval') {
    const action = card.actionId ? workspace.actions.find(a=>a.id===card.actionId) : undefined;
    const status = action?.status || card.status || 'awaiting_review';
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title}</div><span className="chip">{status}</span></div>
      {card.detail && <div className="muted">{card.detail}</div>}
      {action?.status==='awaiting_review' && <div className="row" style={{gap:8,flexWrap:'wrap'}}><Btn small primary onClick={()=>void decideAction(action.id,'approve')}>Approve</Btn><Btn small danger onClick={()=>void decideAction(action.id,'deny')}>Deny</Btn><Btn small onClick={()=>open({type:'review', action})}>Review</Btn></div>}
      {!action && card.actionId && <div className="small muted">Action {card.actionId}</div>}
    </Card>;
  }

  if (card.kind === 'browser') {
    const b = card.browserId ? workspace.browsers.find(x=>x.id===card.browserId) : null;
    const shot = b ? `/v1/${b.mode==='desktop'?'computer':'browser'}/sessions/${encodeURIComponent(b.id)}/screenshot` : '';
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>
      <div className="between"><div style={{fontWeight:600}}>{card.title || b?.title || 'Browser session'}</div><span className="chip">{b?.status || 'ready'}</span></div>
      {shot && <img src={shot} alt="Browser preview" style={{width:'100%',borderRadius:12,border:'1px solid var(--line)',background:'#111',maxHeight:260,objectFit:'contain'}} />}
      <div className="small muted" style={{wordBreak:'break-all'}}>{card.url || b?.url || ''}</div>
      {b && <Btn small primary onClick={()=>open({type:'browser', browser:b})}>Open interactive view</Btn>}
    </Card>;
  }

  if (card.kind === 'file') {
    const f = card.fileId ? workspace.files.find(x=>x.id===card.fileId) : null;
    return <Card style={{padding:16,display:'flex',flexDirection:'column',gap:8}}>
      <div style={{fontWeight:600}}>{card.name || f?.name || 'File'}</div>
      <div className="small muted">{card.mimeType || f?.mimeType || ''}</div>
      {(f?.url || card.url) && <a href={f?.url || card.url} target="_blank" rel="noreferrer" className="small">Open file</a>}
      {f && <Btn small onClick={()=>open({type:'file', file:f})}>Preview</Btn>}
    </Card>;
  }

  return null;
}
