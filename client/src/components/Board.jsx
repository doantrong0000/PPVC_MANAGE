import { useEffect, useRef, useState } from 'react';
import { STAGES, ENG_FROM } from '../lib/constants.js';
import { stageOf, countOn, fileList, daysIn, ageText, cardCmp, lastWho } from '../lib/util.js';
import {
  S, useStore, roleIn, canWork, canMove, projMods, matcher, filterOn, setFilterQ, toggleChip, clearFilter, exportCsv, openIssue, moveTo, defaultWho,
} from '../store.js';
import { Avatar, Icon } from './ui.jsx';
import { land } from '../lib/bob.js';

const CHIP_LABELS = [['hold', 'HOLDING'], ['open', 'Open issues'], ['mine', 'Mine'], ['back', 'Sent back']];

export function Toolbar() {
  useStore();
  const mods = projMods(S.pid), match = matcher();
  const total = mods.length, shown = match ? mods.filter(match).length : total;
  const [open, setOpen] = useState(false);
  const q = useRef(null);
  const F = S.filter, on = filterOn();
  /* "/" jumps to the search box unless the person is typing or a card or dialog is open */
  useEffect(() => {
    const key = e => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || S.open || document.querySelector('dialog[open]')) return;
      const a = document.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
      e.preventDefault(); q.current.focus(); q.current.select();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  /* "Mine" with nothing found and no name to match on: say why rather than just "nothing" */
  const noName = F.c.has('mine') && !defaultWho().trim();
  const none = noName ? 'No cards of yours. The board does not know your name yet: type it in “Firstcut by” or on a step so “Mine” can match it.' : 'No cards match the filter.';
  return (
    <div className={'tbar' + (open ? ' open' : '')} role="search">
      <label className="vh" htmlFor="fQ">Search cards by cast no., name or creator</label>
      <input id="fQ" ref={q} type="search" autoComplete="off" maxLength={80} placeholder="Search cast no., name, creator…  ( / )" value={F.q}
        onChange={e => setFilterQ(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape' && F.q) { e.preventDefault(); e.stopPropagation(); setFilterQ(''); } }} />
      <button className="btn subtle ph" type="button" aria-expanded={String(open)} aria-label={'Filter' + (F.c.size ? ', ' + F.c.size + ' on' : '')} onClick={() => setOpen(v => !v)}>
        Filter <span className={'filt-n' + (F.c.size ? ' on' : '')}>{F.c.size}</span>
      </button>
      <div className="chips" role="group" aria-label="Filter cards">
        {CHIP_LABELS.map(([k, label]) => <button key={k} type="button" className="chip" aria-pressed={String(F.c.has(k))} onClick={() => toggleChip(k)}>{label}</button>)}
      </div>
      <span className={'tb-res' + (on && !shown ? ' none' : '')} role="status">
        {on && <>{shown ? 'Showing ' + shown + '/' + total + ' cards' : none}
          {/* a saved filter that hides every card gets a real button, so nobody mistakes the board for empty */}
          <button type="button" className={shown ? 'linkbtn' : 'btn primary'} onClick={clearFilter}>Clear filter</button></>}
      </span>
      <span className="spacer" />
      <button className="btn subtle" id="fCsv" type="button" disabled={!shown} title={shown ? '' : 'No cards match the filter to export'} onClick={exportCsv}>Export CSV</button>
    </div>
  );
}

function cardLabel(m, files) {
  const parts = ['Cast no. ' + (m.castNo || 'none')];
  if (m.name) parts.push(m.name);
  parts.push(stageOf(m.stage).name, 'Rev ' + (m.rev || '0'));
  if (m.hold) parts.push('on holding' + (m.issue ? ': ' + m.issue.split('\n')[0] : ''));
  if (files) parts.push(files + ' file PDF');
  if (countOn(m.open)) parts.push(countOn(m.open) + ' open issues');
  if (countOn(m.backs)) parts.push('sent back ' + countOn(m.backs) + ' times');
  if (m.creator) parts.push('created by ' + m.creator);
  const w = lastWho(m); if (w) parts.push('updated by ' + w);
  parts.push('in this step ' + ageText(daysIn(m)));
  if (S.busy.has(m.id)) parts.push('saving');
  return parts.join(', ');
}

/* the card being dragged (HTML5 drag and drop keeps no data we can read on dragover) */
const drag = { id: null };

function Card({ m }) {
  const [dragging, setDragging] = useState(false);
  const ref = useRef(null);
  /* a card that just changed boat splashes down into its new column */
  useEffect(() => { land(ref.current, m.id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const d = daysIn(m), busy = S.busy.has(m.id), files = fileList(m).length + (m.pdfLink ? 1 : 0), w = lastWho(m);
  const can = canWork(m) && !busy;
  const open = countOn(m.open), backs = countOn(m.backs);
  const note = m.lastNote && m.lastNote.text;
  return (
    <div ref={ref} className={'card' + (m.hold ? ' hold' : '') + (m.stage === 'finish' ? ' done' : '') + (busy ? ' busy' : '') + (dragging ? ' dragging' : '')}
      role="button" tabIndex={0} data-key={'c:' + m.id} aria-busy={busy ? 'true' : undefined} draggable={can ? 'true' : undefined}
      aria-label={cardLabel(m, files)} title={(m.creator ? 'Created: ' + m.creator : '') + (w ? (m.creator ? ' · ' : '') + 'Updated: ' + w : '')}
      onClick={() => openIssue(m.id)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openIssue(m.id); } }}
      onDragStart={can ? e => { drag.id = m.id; try { e.dataTransfer.setData('text/plain', m.id); e.dataTransfer.effectAllowed = 'move'; } catch { /* old browsers */ } setDragging(true); } : undefined}
      onDragEnd={can ? () => { drag.id = null; setDragging(false); document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); } : undefined}>
      <p className="card-sum">{m.name || '(untitled)'}</p>
      {(m.hold && m.issue) ? <p className="card-issue">{m.issue}</p>
        : note ? <p className={'card-note' + (m.lastNote.resolved ? ' res' : '')} title={(m.lastNote.resolved ? 'Resolved: ' : '') + note}>{(m.lastNote.resolved ? '✓ ' : '') + (m.lastNote.who ? m.lastNote.who + ': ' : '') + note.split('\n')[0]}</p> : null}
      <div className="card-foot">
        <Icon name="type" />
        <span className="key">{m.castNo || '----'}</span>
        {m.hold && <Icon name="flag" className="ico-flag" />}
        <span className="pill" title="Revision">Rev {m.rev || '0'}</span>
        {!!open && <span className="pill openn" title={open + ' open issues'}>{open} open</span>}
        {!!backs && <span className="pill backn" title={'Sent back ' + backs + ' times'}>↩ {backs}</span>}
        {!!files && <span className="meta-n" title={files + ' file PDF'}><Icon name="clip" />{files}</span>}
        <span className="age" title="Time in this step">{ageText(d)}</span>
        {w ? <Avatar name={w} /> : <span style={{ marginLeft: 'auto' }} />}
      </div>
    </div>
  );
}

function dropProps(stage) {
  return {
    onDragOver: e => { const m = drag.id && S.modules.get(drag.id); if (!m || !canMove(m, stage)) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch { /* ignore */ } e.currentTarget.classList.add('drop'); },
    onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('drop'); },
    onDrop: e => { e.preventDefault(); e.currentTarget.classList.remove('drop'); const id = drag.id; drag.id = null; if (id) moveTo(id, stage); },
  };
}

export function Board() {
  useStore();
  const mods = projMods(S.pid);
  const match = matcher(), shown = match ? mods.filter(match) : mods;
  /* with a filter on, a column with no match is marked .min; the phone layout (CSS) narrows it to a strip */
  const nOf = {}; shown.forEach(m => { nOf[m.stage] = (nOf[m.stage] || 0) + 1; });
  const mini = s => !!match && !nOf[s.id];
  const r = roleIn(S.pid);
  return (
    <>
      <div className="view">
        <div className="board" id="board">
          <div className={'bgrid' + (match ? ' fl' : '')} style={match ? { '--gtc': STAGES.map(s => mini(s) ? '40px' : 'min(80vw,272px)').join(' ') } : undefined}>
            {STAGES.map((s, i) => {
              const all = mods.filter(m => m.stage === s.id).length, n = nOf[s.id] || 0, hold = shown.filter(m => m.stage === s.id && m.hold).length;
              return (
                <div key={'h' + s.id} className={'col-head cat-' + s.cat + (mini(s) ? ' min' : '')} data-col={s.id} style={{ '--i': i }} {...dropProps(s.id)}>
                  <div className="ch-row"><span>{s.name}</span><span className="ch-count" title={match ? n + ' match / ' + all + ' cards' : undefined}>({match ? n + '/' + all : n})</span></div>
                  <div className="ch-sub"><span className={'loz cat-' + s.cat}>{s.rev == null ? 'Done' : 'Rev ' + s.rev}</span>{!!hold && <span className="flagn">{hold} holding</span>}</div>
                </div>
              );
            })}
            {STAGES.map((s, i) => {
              const its = shown.filter(m => m.stage === s.id).sort(cardCmp);
              const dropOk = r === 'manager' || r === 'designer' || (r === 'engineer' && i >= ENG_FROM);
              return (
                <div key={'c' + s.id} className={'cell' + (mini(s) ? ' min' : '')} data-col={s.id} style={{ '--i': i }} {...dropProps(s.id)}>
                  {mini(s) && <span className="vname">{s.name}</span>}
                  {its.map(m => <Card key={m.id} m={m} />)}
                  {!its.length && <p className="cell-empty">{match && mods.some(m => m.stage === s.id) ? 'No cards match' : dropOk ? 'Drag cards here' : 'No cards'}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
