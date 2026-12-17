import {loadPublishedProject} from './public-progress.js?v=20261217-payment-confirmation';
import {sharedTopicKey,groupSharedControls,uniqueControlKey} from './shared-controls.js';
import {isTransferControl,transferStatus,transferHistoryItems} from './transfer-controls.js?v=20261123-transfer-timeline';
import {normalizeProject} from './store.js?v=20261217-payment-confirmation';
import {calculateModel} from './model.js?v=20261217-payment-confirmation';
import {formatDate as fmt,todayLocal,daysBetween,addDays} from './dates.js';

const $=id=>document.getElementById(id);
const money=n=>Number(n||0).toLocaleString('zh-TW',{maximumFractionDigits:0});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=(a,b)=>b?Math.round(a/b*100):0;

let models={}, currentView='overview';

const FONT_KEY='yilan-executive-font-size';
function applyFontSize(size='standard'){
  const value=['standard','large','xlarge'].includes(size)?size:'standard';
  document.body.classList.toggle('font-large',value==='large');
  document.body.classList.toggle('font-xlarge',value==='xlarge');
  document.querySelectorAll('[data-font-size]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.fontSize===value)));

}
function restoreFontSize(){
  let size='standard';

  applyFontSize(size);
}

async function loadJSON(path){
  const r=await fetch(path,{cache:'no-store'});
  if(!r.ok) throw new Error(`${path} 載入失敗（${r.status}）`);
  return r.json();
}

// 分類僅供呈現，契約及審查期限仍由單一時程引擎計算。
function isUpperKpi(x){return /^(116年度|上級KPI)/.test(x.category||'');}
function overdueGroups(m){
  const contract=m.schedule.list.filter(x=>x.contractRule && !m.project.versionTracking?.[x.id] && x.overdueDays>0 && !x.effectiveSubmit && !x.effectiveApproval);
  const review=[...m.dashboard.reviewOverdueItems.filter(x=>!m.project.versionTracking?.[x.id]),
    ...m.currentReviews.filter(x=>(x.overdueDays>0||x.actionOverdueDays>0) && !x.approval)
      .map(x=>({...x,reviewOverdueDays:Math.max(x.overdueDays,x.actionOverdueDays),reviewTarget:x.actionDue||x.due}))];
  const targets=m.kpiControls.filter(x=>!x.linkedReview && !x.actualDate && x.due && x.due<m.today && x.computedStatus==='逾期');
  return {contract,review,management:targets.filter(x=>!isUpperKpi(x)),upperKpi:targets.filter(isUpperKpi)};
}
function totals(ms){
  const result={contract:0,management:0,review:0,upperKpi:0};
  const seen={management:new Set(),upperKpi:new Set()};
  for(const m of ms){
    const g=overdueGroups(m);
    result.contract+=g.contract.length;result.review+=g.review.length;
    for(const key of ['management','upperKpi'])
      for(const item of g[key])seen[key].add(uniqueControlKey(item,m.project.id));
  }
  result.management=seen.management.size;result.upperKpi=seen.upperKpi.size;
  return result;
}
function projectFocus(m){
  const g=overdueGroups(m);
  if(g.contract.length)return `契約逾期：${g.contract[0].name}（${g.contract[0].overdueDays}日）`;
  if(g.management.length)return `管理目標逾期 ${g.management.length} 項；${g.management.filter(x=>x.lastProgressDate).length} 項已登錄研討日，例如：${g.management[0].name}（${fmt(g.management[0].lastProgressDate)}），後續待確認`;
  if(g.review.length)return `審查逾期 ${g.review.length} 項，例如：${g.review[0].name}`;
  if(g.upperKpi.length)return `上級KPI逾期 ${g.upperKpi.length} 項，例如：${g.upperKpi[0].name}`;
  const att=m.dashboard.attention[0];
  if(att)return `${att.name}：${att.attentionReason}`;
  if(m.dashboard.phase==='awaiting-sign')return '實際簽約日待確認；不逕認簽約後契約成果逾期。';
  return '目前無已確認逾期事項，請持續追蹤期限與待辦。';
}

function segmentCard(m){
  const p=m.project,d=m.dashboard;
  return `<article class="segment-card segment-${esc(p.id)}">
    <div class="segment-head"><div><h3>${esc(p.name)}</h3><small>${esc(p.title)}</small></div><span class="phase">${esc(d.phaseLabel)}</span></div>
    <div class="key-dates">
      <div class="date-box"><span>決標／契約生效</span><b>${fmt(p.milestones.awardDate)}</b></div>
      <div class="date-box"><span>預定簽約</span><b>${fmt(p.milestones.signDate)}</b></div>
      <div class="date-box"><span>實際簽約</span><b>${fmt(p.milestones.actualSignDate)}</b></div>
    </div>
    <div class="segment-stats">
      <div class="stat-box"><span>契約逾期</span><b>${overdueGroups(m).contract.length}</b></div>
      <div class="stat-box"><span>管理目標逾期</span><b>${overdueGroups(m).management.length}</b></div>
      <div class="stat-box"><span>審查逾期</span><b>${overdueGroups(m).review.length}</b></div>
      <div class="stat-box"><span>上級KPI逾期</span><b>${overdueGroups(m).upperKpi.length}</b></div>
    </div>
    <div class="focus-box"><strong>目前重點</strong><p>${esc(projectFocus(m))}</p></div>
  </article>`;
}

function row(label,desc,date,tag='',tagClass='tag-info'){
  return `<div class="list-row"><div>${tag?`<span class="tag ${tagClass}">${esc(tag)}</span>`:''}<b>${esc(label)}</b><small>${esc(desc||'')}</small></div><time>${fmt(date)}</time></div>`;
}
function projectListCard(title,m,items){
  return `<section class="detail-card"><h3>${esc(m.project.name)}｜${esc(title)}</h3><div class="list">${items.length?items.join(''):'<div class="empty">目前無列管事項</div>'}</div></section>`;
}
function nextMilestone(m){
  const candidates=[
    ...m.dashboard.preSignSpecialItems,
    ...m.schedule.list.filter(x=>!m.project.versionTracking?.[x.id] && !x.effectiveApproval && (x.contractDue || x.managementForecast || x.forecastDue)),
    ...m.currentReviews.filter(x=>!x.approval && (x.actionDue||(!x.submitted&&x.due)))
      .map(x=>({id:'revision-'+x.id,name:`${x.name}（${x.version}版）｜${x.label}`,contractDue:x.actionDue||x.due,view:'review'})),
    ...m.kpiControls.filter(x=>!x.linkedReview && !x.actualDate && x.due).map(x=>({...x,name:x.name,contractDue:x.due,view:isTransferControl(x)?'transfer':'kpi'}))
  ].map(x=>({
    id:x.id,name:x.name,view:x.view || 'progress',
    date:x.contractDue || x.managementForecast || x.forecastDue || null
  })).filter(x=>x.date && x.date>=m.today)
    .sort((a,b)=>a.date.localeCompare(b.date));
  return candidates[0] || null;
}
function managementBrief(){
  const ms=[models.south,models.north];
  const c=totals(ms);
  const overall=c.contract
    ? {label:'契約逾期',cls:'brief-danger',desc:`契約期限逾期 ${c.contract} 項，請優先查核。`,view:'overdue'}
    : c.management
      ? {label:'管理目標需處理',cls:'brief-warning',desc:`管理目標逾期 ${c.management} 項（不屬契約逾期）。`,view:'overdue'}
      : c.review
        ? {label:'審查需催辦',cls:'brief-warning',desc:`審查逾期 ${c.review} 項，需區分PCM契約審查與管理預估。`,view:'overdue'}
        : c.upperKpi
          ? {label:'上級KPI需處理',cls:'brief-warning',desc:`上級KPI逾期 ${c.upperKpi} 項。`,view:'overdue'}
          : {label:'目前無逾期',cls:'brief-ok',desc:'契約、管理目標、審查及上級KPI均無逾期紀錄。',view:'overview'};
  const segment=(m)=>{
    const next=nextMilestone(m);
    if(!next) return `<button type="button" class="brief-segment brief-action" data-view="progress"><span>${esc(m.project.name)}</span><b>目前無近期關鍵節點</b><small>${esc(m.dashboard.phaseLabel)}</small><em>查看進度 →</em></button>`;
    const days=daysBetween(m.today,next.date);
    return `<button type="button" class="brief-segment brief-action" data-view="${esc(next.view)}"><span>${esc(m.project.name)}｜下一關鍵</span><b>${esc(next.name)}</b><small>${fmt(next.date)}・距今 ${days} 日</small><em>${next.view==='transfer'?'查看同月台轉乘':next.view==='kpi'?'查看KPI':'查看進度'} →</em></button>`;
  };
  return `<section class="management-brief">
    <button type="button" class="brief-status brief-action ${overall.cls}" data-view="${overall.view}"><span>主管摘要</span><b>${overall.label}</b><small>${overall.desc}</small><em>${overall.view==='review'?'查看審查':'查看待辦'} →</em></button>
    ${segment(models.south)}
    ${segment(models.north)}
  </section>`;
}
function overviewMilestones(m){
  const ids=['designRiskPlan','execPlan','basic','final'];
  const items=ids.map(id=>{
    const review=m.currentReviews.find(v=>v.id===id);
    if(review){
      const reviewDate=review.actionDue||review.submitted||review.due;
      return `<div class="overview-milestone-row">
        <div class="milestone-name"><b>${esc(review.name)}（${esc(review.version)}版）</b><small>${esc(review.label)}</small></div>
        <div class="milestone-dates"><span>${review.actionDue?(review.actionDeadlineConfirmed?'意見回復期限':'暫定意見回復日'):review.submitted?'本版實際提送':'本版修正期限'} ${fmt(reviewDate)}</span><span>${review.evidenceStatus==='draft'?'函稿／待確認':'退回'} ${fmt(review.returnDate)}</span></div>
        <div class="milestone-diff ${review.overdueDays>0?'late':'pending'}">${review.actionOverdueDays>0?'+ '+review.actionOverdueDays+'日':review.overdueDays>0?'+ '+review.overdueDays+'日':'目前版'}</div>
      </div>`;
    }
    const x=m.schedule.model[id];
    if(!x)return '';
    const planned=x.contractDue || x.managementForecast || null;
    const actual=x.effectiveApproval || null;
    const diff=planned&&actual ? daysBetween(planned,actual) : null;
    const status=actual ? (diff>0?'較預定晚':diff<0?'較預定早':'符合預定') : planned ? '待完成' : '尚未起算';
    const cls=actual ? (diff>0?'late':diff<0?'early':'on') : planned ? 'pending' : 'idle';
    return `<div class="overview-milestone-row">
      <div class="milestone-name"><b>${esc(x.name)}</b><small>${status}</small></div>
      <div class="milestone-dates"><span>預定 ${fmt(planned)}</span><span>實際 ${fmt(actual)}</span></div>
      <div class="milestone-diff ${cls}">${varianceLabel(diff)}</div>
    </div>`;
  }).join('');
  return `<section class="overview-milestones segment-${esc(m.project.id)}">
    <div class="overview-milestone-head"><div><b>${esc(m.project.name)}｜關鍵里程碑</b><small>${esc(m.dashboard.phaseLabel)}</small></div><button type="button" class="mini-link" data-view="progress">看完整進度 →</button></div>
    <div class="overview-milestone-list">${items || '<div class="empty">目前尚無關鍵里程碑資料</div>'}</div>
  </section>`;
}
function renderOverview(){
  $('viewTitle').textContent='南北段總覽';
  $('viewHint').textContent='先看整體狀態與關鍵里程碑；點選上方大項或「看完整進度」查看細項。';
  $('viewBody').innerHTML=`<div class="overview-dashboard">
    ${managementBrief()}
    <div class="segment-grid">${segmentCard(models.south)}${segmentCard(models.north)}</div>
    <div class="kpi-overview-grid">${kpiMiniCard(models.south)}${kpiMiniCard(models.north)}</div>
    <div class="overview-milestone-grid">${overviewMilestones(models.south)}${overviewMilestones(models.north)}</div>
  </div>`;
}
function varianceClass(diff){
  if(diff == null) return 'variance-none';
  if(diff > 0) return 'variance-late';
  if(diff < 0) return 'variance-early';
  return 'variance-on';
}
function varianceLabel(diff){
  if(diff == null) return '尚無實際';
  if(diff > 0) return `+${diff}日`;
  if(diff < 0) return `${diff}日`;
  return '0日';
}
function progressComparison(m){
  const preferred=['designRiskPlan','execPlan','basic','final','tender','worksAward'];
  const rows=[
    ...preferred.map(id=>m.schedule.model[id]).filter(x=>x && !m.project.versionTracking?.[x.id])
      .map(x=>({id:x.id,name:x.name,start:x.forecastStart || x.baselineStart || null,
        planned:x.contractDue || x.managementForecast || x.forecastDue || null,
        actual:x.effectiveApproval || null})),
    ...m.currentReviews.filter(x=>preferred.includes(x.id)).map(x=>({
      id:'current-review-'+x.id,name:x.name+'（'+x.version+'版）',
      start:x.returnDate || x.initialSubmit || x.contractDue || null,
      planned:x.actionDue || x.submitted || x.due || null,actual:x.approval || null,
      dateLabel:x.actionDue?'審查意見回復期限':x.submitted?'本版實際提送':'本版修正期限'
    }))
  ].filter(x=>x.start || x.planned || x.actual);
  if(!rows.length) return '<div class="empty">目前尚無可比較之預定／實際日期。</div>';
  const allDates=rows.flatMap(x=>[x.start,x.planned,x.actual]).filter(Boolean).sort();
  const base=addDays(allDates[0] || m.today,-10);
  const end=addDays(allDates.at(-1) || base,20);
  const maxDays=Math.max(1,daysBetween(base,end) || 1);
  const pos=date=>date ? Math.max(0,Math.min(100,(daysBetween(base,date)||0)/maxDays*100)) : 0;
  const chart=rows.map(x=>{
    const diff=x.planned&&x.actual ? daysBetween(x.planned,x.actual) : null;
    const startPos=pos(x.start || x.planned);
    const plannedPos=pos(x.planned);
    const actualPos=pos(x.actual);
    const plannedWidth=x.start && x.planned && x.planned>=x.start ? plannedPos-startPos : 0;
    return `<div class="variance-row">
      <div class="variance-label"><b>${esc(x.name)}</b><small>預定起始／起算 ${fmt(x.start)}<br>${esc(x.dateLabel||'預定提送')} ${fmt(x.planned)}<br>實際核定 ${fmt(x.actual)}</small></div>
      <div class="variance-bars range-bars">
        <div class="variance-track">${x.start && x.planned && x.planned>=x.start ? `<span class="variance-range planned" title="起始 ${fmt(x.start)} → 預定提送 ${fmt(x.planned)}" style="left:${startPos}%;width:${plannedWidth}%"></span>` : ''}${x.start ? `<i class="range-start" title="起始 ${fmt(x.start)}" style="left:${pos(x.start)}%"></i>` : ''}</div>
        <div class="variance-track">${x.actual ? `<i class="range-actual" title="實際核定 ${fmt(x.actual)}" style="left:${actualPos}%"></i>` : ''}</div>
        <div class="comparison-axis"><span>${fmt(base)}</span><span>${fmt(end)}</span></div>
      </div>
      <div class="variance-diff ${varianceClass(diff)}">${varianceLabel(diff)}</div>
    </div>`;
  }).join('');
  return `<div class="variance-legend"><span><i class="start-dot"></i>起算</span><span><i class="planned-dot"></i>預定區間</span><span><i class="actual-dot"></i>實際完成</span><span>差異＝實際－預定（核定與提送之差，含審查時間）</span></div><div class="variance-chart">${chart}</div>`;
}
function renderProgress(){
  $('viewTitle').textContent='設計進度｜預定・實際・差異';
  $('viewHint').textContent='以「預定起始日→預定提送日」呈現區間；圓點標示起始，菱形標示實際核定。尚未起算的日期為管理預估。';
  const cards=['south','north'].map(id=>{
    const m=models[id];
    const stages=m.dashboard.stages.map(s=>`<div class="stage-row"><span>${esc(s.name)}</span><div class="stage-track"><div class="stage-fill" style="width:${pct(s.completed,s.total)}%"></div></div><b>${s.completed}/${s.total}</b></div>`).join('');
    return `<section class="detail-card progress-detail-card">
      <h3>${m.project.name}｜${esc(m.dashboard.phaseLabel)}</h3>
      <div class="progress-split">
        <div class="stage-block"><h4>成果完成度</h4>${stages}</div>
        <div class="variance-block"><h4>主要里程碑預定／實際差異</h4>${progressComparison(m)}</div>
      </div>
    </section>`;
  }).join('');
  $('viewBody').innerHTML=`<div class="detail-grid">${cards}</div>`;
}
function renderOverdue(){
  $('viewTitle').textContent='逾期分類｜契約・管理・審查';
  $('viewHint').textContent='以同一資料日期計算；管理及上級KPI採原管制目標日，不視為契約逾期；已提送待審查不得列為未提送逾期。';
  $('viewBody').innerHTML='<div class="detail-grid">'+['south','north'].map(id=>{
    const m=models[id],g=overdueGroups(m);
    const contract=g.contract.filter(x=>!m.project.versionTracking?.[x.id]).map(x=>row(x.name,`契約期限 ${fmt(x.contractDue)}｜未提送，逾期 ${x.overdueDays} 日`,x.contractDue,'契約逾期','tag-danger'));
    const management=g.management.map(x=>row(x.name,`原管理目標 ${fmt(x.due)}｜實際研討／辦理 ${fmt(x.lastProgressDate)}｜${x.progressStage||'待確認'}｜${x.actualNote||x.note||''}`,x.due,x.lastProgressDate?'已研討／成果待確認':'管理目標逾期','tag-warn'));
    const review=g.review.map(x=>row(x.name, x.version ? (x.actionDue ? `各單位意見回復期限 ${fmt(x.actionDue)}｜逾期 ${x.actionOverdueDays} 日` : `待提${x.version}版｜退回 ${fmt(x.returnDate)}｜修正逾期 ${x.overdueDays} 日`) : `實際提送 ${fmt(x.effectiveSubmit)}｜${x.pcmReviewContract?'PCM契約審查':'審查管理預估'} ${x.reviewDays}日｜逾期 ${x.reviewOverdueDays} 日`,x.reviewTarget,x.version?(x.actionDue?'審查意見逾期':'修正提送逾期'):'審查逾期','tag-warn'));
    const kpi=g.upperKpi.map(x=>row(x.name,`上級管考目標 ${fmt(x.due)}｜${x.note||''}`,x.due,'上級KPI逾期','tag-warn'));
    const historical=m.kpiControls.filter(x=>x.id.startsWith('north-kickoff-1151006-') && ['26','27','28'].some(n=>x.id.endsWith('-'+n)) && x.actualDate)
      .map(x=>row(x.name,`原管理目標 ${fmt(x.targetDate)}｜實際研討提報 ${fmt(x.actualDate)}｜${x.status}｜${x.actualNote||''}`,x.actualDate,'已提報／後續續管','tag-ok'));
    return projectListCard('契約逾期（'+contract.length+'）',m,contract)+projectListCard('管理目標逾期（'+management.length+'）',m,management)+projectListCard('審查逾期（'+review.length+'）',m,review)+projectListCard('上級KPI逾期（'+kpi.length+'）',m,kpi)+(historical.length?projectListCard('原目標已補登完成（後續仍列管）',m,historical):'');
  }).join('')+'</div>';
}
function renderAttention(){
  $('viewTitle').textContent='重要待辦';
  $('viewHint').textContent='依期限由近到遠排列，逾期事項在前、未訂期限事項在後；含契約、簽約前特別列管及會議／外部管制。';
  const cards=['south','north'].map(id=>{
    const m=models[id],d=m.dashboard;
    const items=d.executiveItems.filter(x=>!m.project.versionTracking?.[x.id]).map(x=>row(x.name,x.description,x.due,x.label,x.kind==='review-action'&&x.actionOverdueDays>0?'tag-danger':x.label==='逾期' || x.attentionPriority===0?'tag-danger':x.kind==='special' || x.attentionPriority===1?'tag-warn':'tag-info'));
    return projectListCard('重要事項',m,items);
  }).join('');
  $('viewBody').innerHTML=`<div class="detail-grid">${cards}</div>`;
}
function kpiStatusClass(status){
  if(status==='逾期') return 'tag-danger';
  if(status==='30日內到期') return 'tag-warn';
  if(status==='待釐清') return 'tag-info';
  return 'tag-ok';
}
function kpiMiniCard(m){
  const s=m.kpiSummary;
  return `<button type="button" class="kpi-mini-card segment-${esc(m.project.id)}" data-view="kpi">
    <span>${esc(m.project.name)}｜KPI／外部管制</span>
    <b>${s.total} 項</b>
    <small>已完成 ${s.completed}｜待釐清 ${s.unclear}｜30日內 ${s.due30}｜管理／KPI目標逾期 ${s.overdue}（非契約逾期）</small>
  </button>`;
}
function renderKpi(){
  $('viewTitle').textContent='KPI／外部管制';
  $('viewHint').textContent='此區「逾期」指會議交辦／管理目標或上級KPI到期未結案，並非設計契約成果逾期。115/10/31 PCM三項已於11/2研討，11/5函送核定結論，但實質交辦仍待成果確認，不得逕行解除列管。';
  const cards=['south','north'].map(id=>{
    const m=models[id];
    const items=m.kpiControls.filter(x=>!x.linkedReview && (!x.actualMilestoneReached || x.followUpOpen)).map(x=>row(x.name,`${x.category}｜${x.scope || '範圍待確認'}｜${x.actualDate ? `實際 ${fmt(x.actualDate)}；` : ''}${x.actualNote || x.note || x.source}`,x.due,x.computedStatus,kpiStatusClass(x.computedStatus)));
    return ['交辦待辦','設計查核','介面決策','上級KPI／外部管制'].map(category=>projectListCard(category,m,m.kpiControls.filter(x=>!x.linkedReview && !isTransferControl(x) && (!x.actualMilestoneReached || x.followUpOpen) && (category==='上級KPI／外部管制' ? !['交辦待辦','設計查核','介面決策','會議追蹤（非KPI）'].includes(x.category) : x.category===category)).map(x=>row(x.name,`${x.scope}｜${x.actualNote || x.note}`,x.due,(x.computedStatus==='逾期'?'管理目標逾期':x.computedStatus),kpiStatusClass(x.computedStatus))))).join('');
  }).join('');
  $('viewBody').innerHTML=`<div class="detail-grid">${cards}</div>`;
}
function meetingItems(m){return m.kpiControls.filter(x=>x.category==='會議追蹤（非KPI）');}
function meetingTag(x){
  if(x.id.endsWith('-meeting')) return '會議已召開／工作未結案';
  if(x.actualDate && /已解除列管/.test(x.status||'')) return '已解除列管';
  return '持續列管';
}
function renderMeeting(){
  $('viewTitle').textContent='115年11月2日分局長核定會議｜全案共管及分段執行';
  $('viewHint').textContent='全案共同議題只列一次；北南段差異與辦理情形各自保留。會議召開及紀錄函送不代表交辦工作已完成。';
  const groups=groupSharedControls([models.north,models.south]).filter(g=>g.key.startsWith('pcm-1151102-'));
  const sections=groups.map(group=>{
    const children=group.segments.map(x=>row(
      (x.segment==='north'?'北段':'南段')+'｜'+x.name,
      [x.scope,x.status,x.note].filter(Boolean).join('｜'),x.due,x.actualDate?'已有實績':'持續列管',
      x.actualDate?'tag-ok':'tag-info')).join('');
    return '<section class="detail-card"><h3>'+esc(group.title)+'</h3>'+children+'</section>';
  }).join('');
  const ungrouped=['north','south'].map(id=>{
    const m=models[id];
    const items=meetingItems(m).filter(x=>!sharedTopicKey(x.id));
    return projectListCard('其他'+(id==='north'?'北段':'南段')+'專屬事項',m,items.map(x=>row(x.name,
      [x.status,x.source,x.note,x.actualNote].filter(Boolean).join('｜'),x.due,meetingTag(x),
      meetingTag(x)==='已解除列管'?'tag-ok':'tag-info')));
  }).join('');
  $('viewBody').innerHTML='<div class="detail-grid">'+sections+ungrouped+'</div>';
}
function renderTransfer(){
  $('viewTitle').textContent='同月台轉乘';
  $('viewHint').textContent='宜蘭新站與高鐵宜蘭站專項；保留已辦理紀錄。函送或紀錄發送不代表方案核定。';
  const cards=['north'].flatMap(id=>{
    const m=models[id],items=m.kpiControls.filter(isTransferControl);
    const studies=(m.specialDeliverables || []).filter(isTransferControl);
    if(!items.length && !studies.length) return [];
    return projectListCard('契約子成果',m,studies.map(x=>row(x.name,[x.note,`實際提送 ${fmt(x.actualSubmitDate)}；實際核定 ${fmt(x.actualApprovalDate)}`].join('｜'),x.parentDue,x.status)))+projectListCard('同月台轉乘',m,items.map(x=>row(x.name,
      [x.scope,x.source,x.actualDate ? `實際辦理日 ${fmt(x.actualDate)}` : '',x.actualNote,x.note].filter(Boolean).join('｜'),
      x.due,transferStatus(x),kpiStatusClass(transferStatus(x)))));
  });
  const history=transferHistoryItems(models.north.project);
  const historyCard=history.length?'<section class="detail-card"><details><summary><strong>歷次辦理歷程（'+history.length+'筆，展開查詢）</strong></summary>'+
    history.map(x=>row(x.title,[x.status,x.documentRef,x.note].filter(Boolean).join('｜'),x.eventDate,x.type==='deadline'?'期限':'歷程',x.type==='deadline'?'tag-warn':'tag-info')).join('')+'</details></section>':'';
  $('viewBody').innerHTML=`<div class="detail-grid">${cards.join('') || '<div class="empty">目前無列管事項</div>'}${historyCard}</div>`;
}
function renderReview(){
  $('viewTitle').textContent='審查狀況';
  $('viewHint').textContent='顯示已提送但尚未核定之成果及審查期限／管理目標。';
  const cards=['south','north'].map(id=>{
    const m=models[id];
    const items=m.dashboard.underReviewItems.filter(x=>!m.project.versionTracking?.[x.id]).map(x=>row(x.name,`${x.pcmReviewContract?'PCM契約':'管理預估'} ${x.reviewDays}日；${x.reviewOverdueDays>0?`逾期 ${x.reviewOverdueDays}日`:'審查中'}`,x.reviewTarget,x.reviewOverdueDays>0?'催辦':'審查中',x.reviewOverdueDays>0?'tag-danger':'tag-info'));
    const periodic=[...(m.insuranceControls || []).filter(x=>x.status!=='已審查／持續保期追蹤').map(x=>row(x.name,x.note,x.coverageEnd || x.coverageStart,x.status,'tag-info')),...(m.monthlyReports || []).filter(x=>x.status!=='已核定／結案').map(x=>row(`${x.month}工作月報`,`${x.documentRef || ''} ${x.calendarVerified ? '' : '假日行事曆待確認'}`,x.due,x.status,x.status==='逾期未提送' ? 'tag-danger' : 'tag-info'))];
    const versions=m.currentReviews.filter(x=>!x.approval).map(x=>row(`${x.name}（${x.version}版）`,
    `${x.label}｜${x.actionDue?(x.actionDeadlineConfirmed?'各單位意見回復期限 ':'暫定意見回復日期 ')+fmt(x.actionDue)+'｜':''}${x.actionSource||''}${x.returnDate?'｜退回 '+fmt(x.returnDate):''}`,
    x.actionDue||(!x.submitted?x.due:null),x.actionDue?(x.actionDeadlineConfirmed?'意見回復列管':'待核發／暫定期限'):x.label,
    x.actionOverdueDays>0||x.overdueDays>0?'tag-danger':'tag-info'));
    return projectListCard('現行版本送審（歷史A版不列入）',m,versions)+projectListCard('其他審查中',m,items)+projectListCard('保險／逐月月報',m,periodic);
  }).join('');
  $('viewBody').innerHTML=`<div class="detail-grid">${cards}</div>`;
}
function renderPayment(){
  $('viewTitle').textContent='經費／付款';
  $('viewHint').textContent='顯示設計／調查付款預估及已確認撥付的辦理狀態；預估金額不代表實發金額。';
  const cards=['south','north'].map(id=>{
    const m=models[id],t=m.payments.totals;
    return `<section class="detail-card"><h3>${m.project.name}｜付款概況</h3>
      <div class="payment-grid">
        <div class="money-box"><span>已達請款條件（含已撥付）</span><b>${money(t.ready.amount)} 元</b><small>${t.ready.count} 項</small></div>
        <div class="money-box"><span>管理預估付款</span><b>${money(t.forecast.amount)} 元</b><small>${t.forecast.count} 項</small></div>
        <div class="money-box"><span>尚待外部條件</span><b>${money(t.external.amount)} 元</b><small>${t.external.count} 項</small></div>
      </div>
      ${m.payments.confirmed.length?`<div class="focus-box"><strong>已確認撥付（${m.payments.confirmed.length} 項）</strong>${m.payments.confirmed.map(p=>`<p>${esc(p.category)}｜${esc(p.name)}：已撥付，確認日 ${fmt(p.paidConfirmedDate)}</p>`).join('')}</div>`:''}
      <div class="focus-box"><strong>最近未撥付預估付款日</strong><p>${fmt(m.payments.nextPayDate)}</p></div>
    </section>`;
  }).join('');
  $('viewBody').innerHTML=`<div class="detail-grid">${cards}</div>`;
}
const renders={overdue:renderOverdue,meeting:renderMeeting,transfer:renderTransfer,overview:renderOverview,progress:renderProgress,attention:renderAttention,kpi:renderKpi,review:renderReview,payment:renderPayment};

function setView(view){
  currentView=view;
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view && b.classList.contains('nav-btn')));
  $('backButton').hidden=view==='overview';
  renders[view]?.();
}
function updateTop(){
  const ms=Object.values(models);
  $('dashboardDate').textContent=fmt(todayLocal());
  const counts=totals(ms);
  $('kpiContractOverdue').textContent=counts.contract;
  $('kpiManagementOverdue').textContent=counts.management;
  $('kpiReviewOverdue').textContent=counts.review;
  $('kpiUpperKpiOverdue').textContent=counts.upperKpi;
  $('kpiDue14').textContent=ms.reduce((n,m)=>n+m.dashboard.executiveDue14,0);
  $('kpiCompleted').textContent=ms.reduce((n,m)=>n+m.dashboard.completed,0);
}

async function init(){
  const catalog=await loadJSON('projects.json');
  const today=todayLocal();
  for(const p of catalog.projects){
    const data=normalizeProject(await loadPublishedProject(p,loadJSON),p.id);
    models[p.id]=calculateModel(data,today);
  }
  restoreFontSize();
  updateTop();setView('overview');
  $('dashboardStatus').textContent='資料已更新';
  document.addEventListener('click',e=>{
    const font=e.target.closest('[data-font-size]');
    if(font){applyFontSize(font.dataset.fontSize);return;}
    const btn=e.target.closest('[data-view]');
    if(btn){setView(btn.dataset.view);return;}
    if(e.target.closest('#backButton')) setView('overview');
  });
}
init().catch(err=>{$('dashboardStatus').textContent='載入失敗：'+err.message;$('viewBody').textContent='無法載入已發布的管制資料';});

