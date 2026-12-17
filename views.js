import {latestReviewItems,currentReviewGanttRows} from './review-workflow.js?v=20261217-public-progress';
import {isTransferControl,transferStatus,transferHistoryItems} from './transfer-controls.js?v=20261123-transfer-timeline';
import {formatDate as fmt, daysBetween, addDays} from './dates.js';

export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e = escapeHTML;
const money = n => Number(n || 0).toLocaleString('zh-TW',{maximumFractionDigits:0});
const percent = n => `${Number(n).toFixed(2)}%`;
const $ = id => document.getElementById(id);
const text = (id,value) => {const el=$(id); if(el) el.textContent=value;};
const html = (id,value) => {const el=$(id); if(el) el.innerHTML=value;};
const tierNames = {ready:'已達請款條件（含已撥付）',forecast:'管理預估付款',external:'尚待外部條件'};
const dueNames = {contract:'契約期限',management:'管理預估期限',external:'外部／條件式'};
const duePill = item => `<span class="timeline-pill deadline-${item.dueType}">${dueNames[item.dueType]}</span>`;
const statusPill = item => `<span class="timeline-pill ${item.status.cls}">${e(item.status.text)}</span>`;
const pred = (item,model) => model.schedule.model[item.predecessor]?.name || (item.triggerType === 'externalNotice' ? '甲方通知' : '—');
const inputDate = (item,kind,editable) => {
  const value = kind === 'submit' ? item.actualSubmit : item.actualApproval;
  return editable ? `<input type="date" data-row="${e(item.id)}" data-kind="${kind}" value="${e(value || '')}" aria-label="${e(item.name)}${kind === 'submit' ? '實際提送日' : '實際核定日'}">` : fmt(value);
};
const tableHTML = (headers,rows) => `<thead><tr>${headers.map(x=>`<th>${e(x)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>`;
const tr = (cells,attrs='') => `<tr ${attrs}>${cells.map(x=>`<td>${x}</td>`).join('')}</tr>`;

export function quickEntryMarkup(model, editable = false, filter = 'urgent') {
  const items = model.dashboard.quickEntryItems.filter(x => !model.project.versionTracking?.[x.id]);
  const source = filter === 'urgent'
    ? items.filter(x => x.attentionPriority <= 2)
    : filter === 'due14'
      ? items.filter(x => x.attentionPriority === 3)
      : filter === 'due30'
        ? items.filter(x => x.attentionPriority === 4)
        : filter === 'review'
          ? items.filter(x => x.effectiveSubmit && !x.effectiveApproval)
          : filter === 'completed'
            ? items.filter(x => x.effectiveApproval)
            : items.filter(x => !x.effectiveApproval);
  const rows = source.map(item => tr([
    `<b>${e(item.name)}</b><div class="small">${e(item.group)}</div>`,
    fmt(item.contractDue),
    editable ? `<input type="date" data-row="${e(item.id)}" data-kind="submit" value="${e(item.actualSubmit || '')}" max="${e(model.today)}" aria-label="${e(item.name)}快速登錄實際提送日">` : fmt(item.actualSubmit),
    `${fmt(item.reviewTarget)}<div class="small">${item.pcmReviewContract ? `PCM契約 ${item.reviewDays}日` : `管理預估 ${item.reviewDays}日`}${item.effectiveSubmit ? '' : '；提送後計算期限'}</div>`,
    editable ? `<input type="date" data-row="${e(item.id)}" data-kind="approval" value="${e(item.actualApproval || '')}" max="${e(model.today)}" aria-label="${e(item.name)}快速登錄實際核定日">` : fmt(item.actualApproval),
    `${statusPill(item)}${editable && (item.actualSubmit || item.actualApproval) ? `<button type="button" class="quick-clear" data-clear-row="${e(item.id)}">清除實績</button>` : ''}`
  ],`data-quick-node-id="${e(item.id)}"`));
  return rows.join('') || '<tr><td colspan="6" class="center">目前尚無已正式起算或已登錄實績之成果。</td></tr>';
}

// Used by the screen and Excel export. No DOM reads, no positional data parsing.
export function tableMarkup(model, editable = false) {
  const scheduleRows = model.schedule.list.filter(item => !model.project.versionTracking?.[item.id]).map(item => tr([
    e(item.group),e(item.name),duePill(item),e(pred(item,model)),
    item.days == null ? '—' : `${item.days}日`,fmt(item.contractDue),fmt(item.managementForecast),
    inputDate(item,'submit',editable),
    `${fmt(item.reviewTarget)}<div class="small">${item.pcmReviewContract ? `PCM契約 ${item.reviewDays}日` : `管理預估 ${item.reviewDays}日`}</div>`,
    inputDate(item,'approval',editable),
    `${statusPill(item)}${item.holiday ? '<div class="small">期限逢假日，不順延</div>' : ''}`,
    e(item.note)
  ],`data-node-id="${e(item.id)}"`));
  const ruleRows = model.schedule.list.filter(item => !model.project.versionTracking?.[item.id]).map(item => tr([
    e(item.group),e(item.name),e(pred(item,model)),duePill(item),fmt(item.forecastStart),
    fmt(item.contractDue),fmt(item.managementForecast),fmt(item.actualSubmit),fmt(item.actualApproval),statusPill(item),e(item.payment || '—')
  ],`data-node-id="${e(item.id)}"`));
  const dependencyRows = model.schedule.list.filter(item => !model.project.versionTracking?.[item.id]).map(item => tr([
    e(item.group),`${e(item.name)}<div class="small">${e(item.note)}</div>`,e(pred(item,model)),duePill(item),
    item.days == null ? '—' : `${item.days}日`,fmt(item.baselineDue),fmt(item.forecastDue),
    `基準偏移 ${item.forecastShift} 日<br>${statusPill(item)}`,e(item.payment || '—')
  ],`data-node-id="${e(item.id)}"`));
  const paymentRows = model.payments.list.map(payment => tr([
    e(payment.category),e(payment.name),`<span class="payment-tier-pill payment-tier-${payment.tier}">${payment.paidConfirmedDate?'已撥付':tierNames[payment.tier]}</span>${payment.paidConfirmedDate?'<br>確認日：'+fmt(payment.paidConfirmedDate):''}`,
    percent(payment.ratio),fmt(payment.triggerDate),fmt(payment.payDate),money(payment.amount),
    payment.designCumulative == null ? '—' : percent(payment.designCumulative),payment.year || '—',e(payment.note)
  ],`data-payment-id="${e(payment.paymentId)}" data-payment-tier="${payment.tier}"`));
  const yearRows = model.payments.years.map(year => tr([`${year.year}（民國${Number(year.year)-1911}年）`,money(year.ready),money(year.forecast),money(year.amount),year.count]));
  const controlRow = item => tr([
    e(item.category),
    `<b>${e(item.name)}</b><div class="small">${e(item.scope || '—')}</div>${item.children?.length ? `<details><summary>子清單：${item.children.filter(x=>x.actualDate).length}/${item.children.length} 已取得</summary>${item.children.map(child=>`<div><b>${e(child.name)}</b>${editable ? `<input type="date" data-kpi-id="${e(item.id)}" data-child-id="${e(child.id)}" data-kpi-field="actualDate" value="${e(child.actualDate || '')}" max="${e(model.today)}" aria-label="${e(child.name)}取得日"><textarea data-kpi-id="${e(item.id)}" data-child-id="${e(child.id)}" data-kpi-field="actualNote" aria-label="${e(child.name)}文號與缺件">${e(child.actualNote || '')}</textarea>` : `${fmt(child.actualDate)} ${e(child.actualNote || '')}`}</div>`).join('')}</details>` : ''}`,
    fmt(item.targetDate),
    fmt(item.internalTargetDate),
    editable ? `<input type="date" data-kpi-id="${e(item.id)}" data-kpi-field="actualDate" value="${e(item.actualDate || '')}" max="${e(model.today)}" aria-label="${e(item.name)}實際完成日">` : fmt(item.actualDate),
    `<span class="timeline-pill ${item.computedStatus === '逾期' ? 'tl-danger' : item.computedStatus === '30日內到期' ? 'tl-warning' : item.computedStatus === '待釐清' ? 'tl-external' : 'tl-normal'}">${e(item.category==='會議追蹤（非KPI）' ? (item.id.endsWith('-meeting') ? '會議已召開（議題未結案）' : (item.status || '持續列管')) : (item.computedStatus==='逾期' && item.status ? '管理目標逾期／'+item.status : item.computedStatus))}</span>`,
    e(item.source || '—'),
    `${item.lastProgressDate ? `<div class="small"><b>實際研討／辦理日期：${fmt(item.lastProgressDate)}</b>｜${e(item.progressStage||'持續追蹤')}</div>` : ''}${editable ? `<textarea data-kpi-id="${e(item.id)}" data-kpi-field="actualNote" aria-label="${e(item.name)}實際辦理情形">${e(item.actualNote || '')}</textarea>` : e(item.actualNote || '')}<div class="small">${e(item.progressEvidence || '')}</div><div class="small">${e(item.note || '')}</div>`
  ],`data-kpi-id="${e(item.id)}"`);
  const headers=['類別','管制事項／子清單','來源目標日期','局內目標日期','實際完成日','狀態','依據','辦理情形／證據／備註'];
  const grouped = category => tableHTML(headers,model.kpiControls.filter(x=>!x.linkedReview && !isTransferControl(x) && (!x.actualMilestoneReached || x.followUpOpen) && x.category===category).map(controlRow));
  const revisionRows=latestReviewItems(model.project,model.schedule,model.today).map(item=>{
    const source=model.project.versionTracking[item.id] || {};
    const showHistory=(item.history||[]).map(h=>`<div><b>${e(h.version||'')}版</b>｜提送 ${fmt(h.submittedDate)}｜退回／審查 ${fmt(h.reviewLetterDate)}｜${e(h.outcome||'')}｜${e(h.reviewLetterNumber||'')}</div>`).join('');
    const currentDueLabel=item.actionDue ? (item.actionDeadlineConfirmed?'各單位審查意見回復期限':'暫定各單位審查意見回復期限（書函待核發）') : item.submitted ? '本版提送期限（歷史）' : item.dueKind==='revision' ? '修正提送期限' : '契約提送期限';
    const dueEdit=editable ? `<input type="date" data-revision-id="${e(item.id)}" data-revision-field="currentDue" value="${e(source.currentDue||'')}" aria-label="目前版本送審期限">` : `${e(currentDueLabel)}：${fmt(item.actionDue||item.due)}`;
    const submitEdit=editable ? `<input type="date" data-revision-id="${e(item.id)}" data-revision-field="currentSubmittedDate" value="${e(item.submitted)}" max="${e(model.today)}" aria-label="目前版本實際送審日">` : fmt(item.submitted);
    const verEdit=editable ? `<input type="text" data-revision-id="${e(item.id)}" data-revision-field="currentVersion" value="${e(item.version)}" aria-label="目前送審版次">` : `${e(item.version)}版`;
    return tr([e(item.name),verEdit,`<b>${e(item.label)}</b>`,`各單位意見回復${item.actionDeadlineConfirmed?'':'（待核發確認）'}：${fmt(item.actionDue)}<div class="small">${e(item.actionSource||'')}</div>退回／審查：${fmt(item.returnDate)}`,dueEdit,submitEdit,
      `<details><summary>查詢歷次審查及原契約基準</summary>${showHistory}<div>原契約期限：${fmt(item.contractDue)}；首次提送：${fmt(item.initialSubmit)}；原核定：${fmt(item.originalApproval)}</div><div>${e(source.requirement||'')}</div></details>`],
      `data-revision-node-id="${e(item.id)}"`);
  });
  const recordInput=(item,key,type,attribute,label)=>editable ? `<input type="${type}" ${attribute} data-record-field="${key}" value="${e(item[key] || '')}" ${['submitDate','reviewDate','revisionRequestDate','resubmitDate','approvalDate','renewalSubmitDate'].includes(key) ? `max="${model.today}"` : ''} aria-label="${e(label)}">` : e(item[key] || '—');
  const insuranceRows=(model.insuranceControls || []).map(item=>{const attr=`data-insurance-id="${e(item.id)}"`;return tr([e(item.name),recordInput(item,'coverageStart','date',attr,'起保日'),recordInput(item,'coverageEnd','date',attr,'保期截止日'),recordInput(item,'submitDate','date',attr,'保單及收據提送日'),recordInput(item,'approvalDate','date',attr,'審查完成日'),recordInput(item,'renewalSubmitDate','date',attr,'續保提送日'),e(item.status),recordInput(item,'documentRef','text',attr,'保單／文號／收據'),recordInput(item,'note','text',attr,'保險審查及續保備註')]);});
  const reportRows=(model.monthlyReports || []).map(item=>{const attr=`data-report-month="${item.month}"`;return tr([e(item.month),`${fmt(item.baseDue)}<br>順延試算：${fmt(item.adjustedDue)}<br>${item.calendarVerified ? '行事曆已確認' : '假日行事曆待確認'}<br>${recordInput(item,'dueOverride','date',attr,'本期確認期限')}`,recordInput(item,'submitDate','date',attr,'實際收文日'),recordInput(item,'reviewDate','date',attr,'審查日'),recordInput(item,'revisionRequestDate','date',attr,'通知修正日'),recordInput(item,'resubmitDate','date',attr,'修正提送日'),recordInput(item,'approvalDate','date',attr,'核定日'),e(item.status),recordInput(item,'documentRef','text',attr,'收文／審查文號'),recordInput(item,'note','text',attr,'月報內容與缺失')]);});
  return {
    revisionTrackingTable:tableHTML(['工作／成果','目前版次','目前狀態','審查意見回復／退回','期限分類與日期','本版實際提送','完整歷史'],revisionRows),
    insuranceTable:tableHTML(['險種','起保日','保期截止','文件提送','審查完成','續保提送','狀態','保單／文號／收據','備註'],insuranceRows),
    monthlyReportTable:tableHTML(['報告月份','每月10日基準／假日順延／本期確認期限','收文日','審查日','通知修正','修正提送','核定日','狀態','文號','備註'],reportRows),
    scheduleTable:tableHTML(['階段','成果／工作','期限性質','起算基準','契約日數','契約期限','管理預估期限','實際提送日','PCM審查期限／目標','實際核定日','狀態','說明'],scheduleRows),
    contractRuleTable:tableHTML(['類別','工作／成果','前置節點','期限性質','起算日','契約期限','管理預估期限','實際提送','實際核定','狀態','付款連動'],ruleRows),
    dependencyTable:tableHTML(['類別','工作／成果','前置節點','期限性質','契約日數','管理基準日期','目前提送預估／實際','延誤判讀','付款連動'],dependencyRows),
    paymentTable:tableHTML(['類別','付款條件','付款性質','比例','條件日期（實際／預估）','預估付款日','預估金額','設計累計','年度','備註'],paymentRows),
    yearSummary:tableHTML(['年度','已達條件預估金額（含已撥付）','管理預估金額','合計','筆數'],yearRows.length ? yearRows : [tr(['目前沒有可推估付款日之資料','—','—','—','—'])]),
    ...(model.project.id === 'north' ? {
    transferStudyTable:tableHTML(['契約子成果','依據／期限','實際提送','實際核定','狀態'],(model.specialDeliverables || []).filter(isTransferControl).map(x=>tr([e(x.name),e(x.note)+'<br>'+fmt(x.parentDue),fmt(x.actualSubmitDate),fmt(x.actualApprovalDate),e(x.status)]))),
    transferControlTable:tableHTML(headers,model.kpiControls.filter(isTransferControl).map(item=>controlRow({...item,computedStatus:transferStatus(item)}))),
    transferHistoryTable:tableHTML(['事件日期','階段／歷程','辦理狀態','依據文號','說明'],transferHistoryItems(model.project).map(x=>tr([fmt(x.eventDate),e(x.title),e(x.status),e(x.documentRef),e(x.note)]))),
    } : {}),
    meetingControlTable:tableHTML(headers,model.kpiControls.filter(x=>!x.linkedReview && x.category==='會議追蹤（非KPI）').map(controlRow)),
    meetingTaskTable:grouped('交辦待辦'),
    designChecklistTable:grouped('設計查核'),
    interfaceControlTable:grouped('介面決策'),
    completedControlTable:tableHTML(headers,model.kpiControls.filter(x=>!x.linkedReview && x.computedStatus==='已完成').map(controlRow)),
    kpiControlTable:tableHTML(['類別','管制事項','計畫管控達成時間','局內管控達成時間','實際完成日','狀態','來源','實際辦理情形／備註'],model.kpiControls.filter(x=>!x.linkedReview && !isTransferControl(x) && (!x.actualMilestoneReached || x.followUpOpen) && !['交辦待辦','設計查核','介面決策','會議追蹤（非KPI）','版本送審（非KPI）','審查追蹤（非KPI）'].includes(x.category)).map(controlRow))
  };
}

export function exportHTML(model) {
  const names = {revisionTrackingTable:'版本送審現行管制及歷程',meetingControlTable:'115年11月2日研討會及解除列管',transferStudyTable:'同月台轉乘契約子成果',transferControlTable:'同月台轉乘',transferHistoryTable:'同月臺轉乘歷次辦理歷程',insuranceTable:'保險文件及保期',monthlyReportTable:'逐月工作月報',meetingTaskTable:'交辦待辦',designChecklistTable:'設計查核',interfaceControlTable:'介面決策',completedControlTable:'已結案',scheduleTable:'履約主時程',contractRuleTable:'契約時限主檔',dependencyTable:'前後置關聯',paymentTable:'付款預測',yearSummary:'年度資金需求',kpiControlTable:'會議紀錄／非契約KPI與外部管制'};
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${e(model.project.name)}履約管制</title></head><body><h1>${e(model.project.name)}履約與付款管制</h1><p>資料日期：${fmt(model.today)}；用地及監造付款未納入本版年度彙整。</p>${Object.entries(tableMarkup(model)).map(([id,markup])=>`<h2>${names[id]}</h2><table border="1">${markup}</table>`).join('')}</body></html>`;
}

export function renderNavigation(catalog,activeId) {
  $('projectSelect').innerHTML = catalog.projects.map(x=>`<option value="${e(x.id)}" ${x.id === activeId ? 'selected' : ''}>${e(x.name)}</option>`).join('');
  html('segmentButtons',catalog.projects.map(x=>`<button type="button" class="segment-btn ${x.id === activeId ? 'active' : ''}" data-project="${e(x.id)}">${e(x.name)}</button>`).join(''));
}
function renderForms(model,readOnly,catalog) {
  const p = model.project;
  text('heroTitle',`宜蘭至羅東鐵路高架化計畫｜${p.name}履約＋付款管制`);
  text('heroSub',p.title);
  renderNavigation(catalog,p.id);
  for (const key of ['awardDate','evaluationDate','workStartDate','signDate','actualSignDate']) {
    const el=$(key);
    if (el) el.value=p.milestones[key] || '';
  }
  if ($('actualSignDate')) $('actualSignDate').max=model.today;
  for (const [key,value] of Object.entries(p.dates)) if ($(key)) $(key).value=value || '';
  if ($('allWorksAwardDate')) {
    $('allWorksAwardDate').readOnly = model.construction.total > 0;
    $('allWorksAwardDate').title = model.construction.total > 0 ? '由施工分標實際決標日自動計算' : '';
  }
  text('allWorksAwardHint',model.construction.total > 0
    ? `已建立 ${model.construction.total} 個施工分標；全部決標日由系統自動計算。`
    : '未建立施工分標清單時可手動登錄；建立後由各分標實際決標日自動判定。');
  $('pcmDays').value=p.settings.pcmDays;
  text('pcmContractReviewSummary', [['basic','基本設計'],['final','細部設計（期末設計）'],['tender','草擬招標文件']]
    .map(([id,label]) => `${label}：${model.schedule.model[id].reviewDays}日`).join('　｜　'));
  $('payMode').value=String(p.settings.payWorkdays);
  // Preserve imported nonstandard administrative estimates rather than silently resetting them.
  if (!$('payMode').value) {const option=document.createElement('option');option.value=String(p.settings.payWorkdays);option.textContent=`自訂 ${p.settings.payWorkdays} 工作天`;$('payMode').append(option);$('payMode').value=option.value;}
  $('forecastMode').value=p.settings.forecastMode;
  $('holidays').value=p.settings.holidays.join(', ');
  $('soilWaterEnabled').checked=p.settings.enabledRules.soilWaterPlan === true;
  const milestones = [['決標／契約生效',p.milestones.awardDate],['評選',p.milestones.evaluationDate],['工作啟始',p.milestones.workStartDate],['簽約預定',p.milestones.signDate],[model.schedule.signing.effective ? '實際簽約' : '待確認實際簽約',p.milestones.actualSignDate]];
  html('badges',milestones.filter(([,d])=>d).map(([label,date])=>`<span class="badge">${label} ${fmt(date)}</span>`).join(''));
  text('budgetNote',`${p.name}預算總額 ${money(p.budget.total)} 元；發包技術服務費 ${money(p.budget.serviceTotal)} 元。${p.amountsLocked ? '契約與預算金額已確認一致，金額欄位已鎖定。' : ''}${p.notes || ''}`);
  const labels = {survey:'補充測量',geo:'補充地質調查',utility:'管線調查',land:'用地及地上物相關作業',design:'工程設計',supervision:'施工監造'};
  $('budgetTable').querySelector('tbody').innerHTML=Object.entries(labels).map(([key,label])=>tr([
    label,money(p.budget[key]),(readOnly || p.amountsLocked) ? money(p.contract[key]) : `<input type="number" min="0" step="any" class="contractAmt" data-budget="${key}" value="${p.contract[key]}" aria-label="${label}契約分項金額">`,
    money(p.settings.forecastMode === 'contract' ? p.contract[key] : p.budget[key]),key === 'supervision' ? '保留資料，暫不納入本版管制' : '依原預算／契約基準'
  ])).join('');
  html('noticeInputs',model.schedule.list.filter(x=>x.triggerType === 'externalNotice').map(x=>`<div class="field"><label>${e(x.name)}：甲方通知日<input type="date" data-notice="${e(x.id)}" value="${e(p.notices[x.id] || '')}"></label></div>`).join(''));

  const packageRows = model.construction.packages.map(pkg => tr([
    readOnly ? e(pkg.code || '—') : `<input type="text" data-package-id="${e(pkg.id)}" data-package-field="code" value="${e(pkg.code)}" aria-label="施工分標標號">`,
    readOnly ? e(pkg.name || '—') : `<input type="text" data-package-id="${e(pkg.id)}" data-package-field="name" value="${e(pkg.name)}" aria-label="施工分標標名">`,
    readOnly ? e(pkg.scope || '—') : `<input type="text" data-package-id="${e(pkg.id)}" data-package-field="scope" value="${e(pkg.scope)}" aria-label="施工分標工程範圍">`,
    readOnly ? fmt(pkg.plannedTenderDate) : `<input type="date" data-package-id="${e(pkg.id)}" data-package-field="plannedTenderDate" value="${e(pkg.plannedTenderDate)}">`,
    readOnly ? fmt(pkg.actualAwardDate) : `<input type="date" data-package-id="${e(pkg.id)}" data-package-field="actualAwardDate" value="${e(pkg.actualAwardDate)}">`,
    readOnly ? '' : `<button type="button" class="mini-btn" data-remove-package="${e(pkg.id)}">刪除</button>`
  ],`data-package-row="${e(pkg.id)}"`));
  $('packageTable').querySelector('tbody').innerHTML = packageRows.join('') || `<tr><td colspan="6" class="center">尚未建立施工分標；待基本設計採購策略／甲方指示確認後再登錄。</td></tr>`;
  html('packageSummary',`<div class="note">目前 ${model.construction.total} 標；已決標 ${model.construction.awarded} 標；各分標工程全部決標日：<b>${fmt(model.construction.allWorksAwardDate)}</b></div>`);
  const config=model.project.monthlyReportConfig || {};
  html('periodicConfig', ['firstMonth','lastMonth','calendarConfirmedThrough'].map((key,i)=>`<label>${['首期報告月份','末期月份（空白則動態顯示至本月後2個月）','假日及補班行事曆已核對至'][i]}${readOnly ? e(config[key] || '—') : `<input type="month" data-report-config="${key}" value="${e(config[key] || '')}">`}</label>`).join('')+['holidays','workingDates'].map(key=>`<label>${key==='holidays' ? '法定假日／補假 YYYY-MM-DD（空白分隔）' : '補班日期 YYYY-MM-DD（優先於週末）'}${readOnly ? e((model.project.settings[key] || []).join(' ')) : `<textarea data-calendar-field="${key}">${e((model.project.settings[key] || []).join(' '))}</textarea>`}</label>`).join(''));
  html('periodicSummary',`<p>保險 ${model.insuranceControls.length} 項；待審查 ${model.insuranceControls.filter(x=>x.status==='已提送待審查').length}；到期／續保提醒 ${model.insuranceControls.filter(x=>x.daysToExpiry!=null && x.daysToExpiry<=30).length}。月報 ${model.monthlyReports.length} 期；已核定 ${model.monthlyReports.filter(x=>x.status==='已核定／結案').length}；未核定事項持續追蹤。</p>`);
  const managementOverdue=model.kpiControls.filter(x=>!x.actualDate && x.due && x.due<model.today && x.computedStatus==='逾期' && !/^(116年度|上級KPI)/.test(x.category||''));
  const upperOverdue=model.kpiControls.filter(x=>!x.actualDate && x.due && x.due<model.today && x.computedStatus==='逾期' && /^(116年度|上級KPI)/.test(x.category||''));
  html('overdueControlSummary',`逾期分類｜契約 ${model.dashboard.overdue} 項｜管理目標 ${managementOverdue.length} 項｜審查 ${model.dashboard.reviewOverdue} 項｜上級KPI ${upperOverdue.length} 項。管理及KPI目標逾期不等於契約逾期；原期限不自動展延。`);
  html('kpiControlSummary',`<div class="note">11月2日研討會獨立列管，召開不等於解除；其他會議事項依交辦、查核及介面分流。含KPI／外部管制共 <b>${model.kpiSummary.total}</b> 項，待釐清 <b>${model.kpiSummary.unclear}</b> 項。此區不連動契約期限、付款或履約逾期判讀。</div>`);

  const specialRows = model.specialDeliverables.map(item => tr([
    e(item.parentName),e(item.name),fmt(item.parentDue),
    readOnly ? fmt(item.actualSubmitDate) : `<input type="date" data-special-id="${e(item.id)}" data-special-field="actualSubmitDate" value="${e(item.actualSubmitDate || '')}">`,
    readOnly ? fmt(item.actualApprovalDate) : `<input type="date" data-special-id="${e(item.id)}" data-special-field="actualApprovalDate" value="${e(item.actualApprovalDate || '')}">`,
    `${e(item.note)}<div class="small">狀態：${e(item.status)}</div>`
  ]));
  $('specialDeliverableTable').querySelector('tbody').innerHTML = specialRows.join('') || `<tr><td colspan="6" class="center">目前無標段特有子成果。</td></tr>`;
}

function renderDashboard(model) {
  const d=model.dashboard;
  text('overviewToday',fmt(model.today));text('ovProject',model.project.name);
  text('ovSignDate',fmt(model.schedule.awardDate));
  text('ovOverallStatus',d.overall);text('ovProgress',`${d.progress}%`);text('ovProgressText',`${d.completed} / ${d.total}`);
  $('ovProgressBar').style.width=`${d.progress}%`;
  for (const [id,key] of Object.entries({ovOverdue:'overdue',ovDue14:'due14',ovDue30:'due30',ovPendingApproval:'underReview',ovCompleted:'completed'})) text(id,d[key]);
  text('overviewSub',`目前階段：${d.phaseLabel}。一般履約自實際簽約日起算；決標日起算之特殊事項另列，不計入簽約前正式履約項目。`);
  const pendingControls=model.kpiControls.filter(x=>!x.linkedReview && x.computedStatus==='逾期' && x.due && x.due<model.today);
  const mgt=pendingControls.filter(x=>!/^(116年度|上級KPI)/.test(x.category||''));
  const upper=pendingControls.filter(x=>/^(116年度|上級KPI)/.test(x.category||''));
  const counts=[['契約逾期',d.overdue],['管理目標逾期',mgt.length],['審查逾期',d.reviewOverdue],['上級KPI逾期',upper.length]];
  html('overviewOverdueClasses',counts.map(([label,n])=>`<div style="border:1px solid #e1e7ef;border-radius:9px;padding:10px"><span style="display:block;font-size:14px">${e(label)}</span><strong style="font-size:24px">${n}</strong><span> 項</span></div>`).join(''));
  html('overviewManagementNotes',mgt.length ? `<strong>管理目標落後事項（原期限不展延）：</strong>${mgt.map(x=>`<p style="margin:6px 0"><b>${e(x.name)}</b>｜目標 ${fmt(x.due)}｜${e(x.status||'持續列管')}｜實際研討 ${fmt(x.lastProgressDate)}<br>${e(x.actualNote||'')}</p>`).join('')}` : '<span>目前無管理目標逾期。</span>');

  const workViewMarkup = items => items.length ? items.slice(0,6).map(x=>`<div class="work-view-row"><span class="timeline-pill attention-${x.attentionPriority}">${e(x.attentionLabel)}</span><b>${e(x.name)}</b><small>${e(x.attentionReason)}</small><time>${fmt(x.effectiveSubmit && !x.effectiveApproval ? x.reviewTarget : x.contractDue)}</time></div>`).join('') : '<div class="overview-empty">目前無列管事項</div>';
  html('preSignSpecialWorks',d.preSignSpecialItems.length ? d.preSignSpecialItems.map(x=>`<div class="work-view-row"><span class="timeline-pill tl-external">簽約前特別列管</span><b>${e(x.name)}</b><small>${e(x.note)}</small><time>${fmt(x.contractDue)}</time></div>`).join('') : '<div class="overview-empty">目前無簽約前特別列管事項</div>');
  text('preSignSpecialCount',d.preSignSpecialItems.length);
  html('ovTodayWorks',workViewMarkup(d.workViews.today));
  html('ov14Works',workViewMarkup(d.workViews.due14));
  html('ov30Works',workViewMarkup(d.workViews.due30));
  text('ovTodayCount',d.workViews.today.length);
  text('ov14Count',d.workViews.due14.length);
  text('ov30Count',d.workViews.due30.length);
  const activeQuickFilter = document.querySelector('[data-quick-filter].active')?.dataset.quickFilter || 'urgent';
  html('quickPerformanceBody',quickEntryMarkup(model,!document.body.classList.contains('view-mode'),activeQuickFilter));
  text('quickPerformanceCount',d.workbenchCounts.open);
  text('wbUrgentCount',d.workbenchCounts.urgent);
  text('wb14Count',d.workbenchCounts.due14);
  text('wb30Count',d.workbenchCounts.due30);
  text('wbReviewCount',d.workbenchCounts.review);
  text('wbOpenCount',d.workbenchCounts.open);
  text('wbCompletedCount',d.workbenchCounts.completed);
  html('ovStageList',d.stages.map(x=>`<div class="stage-item"><span>${e(x.name)}</span><b>${x.completed}/${x.total}</b></div>`).join(''));
  document.querySelector('.payment-kpis').innerHTML=Object.entries(model.payments.totals).map(([tier,t])=>`<div class="payment-kpi"><span>${tierNames[tier]}</span><b>${t.count} 項</b><small>${money(t.amount)} 元</small></div>`).join('')+(model.payments.confirmed.length?`<div class="payment-kpi"><span>已確認撥付</span><b>${model.payments.confirmed.length} 項</b><small>詳付款明細</small></div>`:'')+`<div class="payment-kpi"><span>最近未撥付預估付款日</span><b>${fmt(model.payments.nextPayDate)}</b></div>`;
  const c=model.summary.counts;
  document.querySelector('#contractRuleControl .timeline-kpis').innerHTML=[['目前標段',e(model.project.name)],['履約階段',e(d.phaseLabel)],['已正式起算成果',`${d.started} 項`],['尚待起算成果',`${d.notStarted} 項`],['已起算契約期限節點',`${c.contract} 項`],['管理預估節點',`${c.management} 項`],['外部／條件式節點',`${c.external} 項`],['目前已起算之最末契約期限',fmt(model.summary.lastContract)]].map(([label,value])=>`<div><span>${label}</span><b>${value}</b></div>`).join('');
}

function renderTimeline(model) {
  text('tlStartDate',fmt(model.schedule.awardDate));text('tlForecastFinish',fmt(model.summary.lastForecast));
  text('tlDelayDays',`${model.summary.maxShift} 日`);text('tlAffectedCount',`${model.summary.affected.length} 項`);
  html('delayImpactBox',model.summary.affected.length ? model.summary.affected.map(x=>{const details=[x.submitDelay>0?`提送逾期 ${x.submitDelay} 日`:null,(x.reviewDelay>0||x.reviewOverdueDays>0)?`${x.pcmReviewContract ? 'PCM契約審查逾期' : '審查超過管理目標'} ${Math.max(x.reviewDelay,x.reviewOverdueDays||0)} 日`:null,x.forecastShift>0?`管理基準偏移 ${x.forecastShift} 日`:null].filter(Boolean).join('；');return `<div class="delay-item"><div><b>${e(x.name)}</b><span>${details}</span></div><strong>${x.forecastShift>0?`+${x.forecastShift} 日`:'—'}</strong><small>管理基準 ${fmt(x.baselineDue)} → 目前 ${fmt(x.forecastDue)}</small></div>`;}).join('') : '<div class="delay-ok">目前沒有已登錄日期造成的基準偏移或審查超時；未提送之契約逾期請見總覽。</div>');
  html('paymentMilestoneStrip',model.payments.list.map(p=>`<div class="pay-node payment-${p.tier}" data-payment-id="${e(p.paymentId)}"><div class="pay-dot"></div><b>${e(p.category)}｜${e(p.name)}</b><span>${percent(p.ratio)}｜${money(p.amount)} 元</span><small>條件：${fmt(p.triggerDate)}<br>預估付款：${fmt(p.payDate)}${p.paidConfirmedDate?'<br>撥付確認：'+fmt(p.paidConfirmedDate):''}</small><em class="payment-tier-strip-tag">${p.paidConfirmedDate?'已撥付':tierNames[p.tier]}</em></div>`).join(''));
  const items=[...model.schedule.list.filter(x=>!model.project.versionTracking?.[x.id] && (x.baselineDue || x.forecastDue || x.actualApproval)), ...currentReviewGanttRows(model)];
  const dates=items.flatMap(x=>[x.baselineStart,x.baselineDue,x.forecastStart,x.forecastDue,x.actualApproval]).filter(Boolean).sort();
  if (!dates.length) {html('ganttChart','<div class="timeline-empty">尚無足夠日期可繪製甘特圖。</div>');return;}
  const min=addDays(dates[0],-10),max=addDays(dates.at(-1),20),total=Math.max(1,daysBetween(min,max));
  const pos=d=>Math.max(0,Math.min(100,daysBetween(min,d)/total*100));
  const bar=(start,end,cls)=>start && end ? `<div class="gantt-bar ${cls}" title="起始 ${fmt(start)} → 結束 ${fmt(end)}" style="left:${pos(start)}%;width:${Math.max(.6,pos(end)-pos(start))}%"></div>` : '';
  html('ganttChart',`<div class="gantt-axis"><div class="gantt-label-head">工作／成果</div><div class="gantt-range">${fmt(min)} — ${fmt(max)}</div></div>${items.map(x=>`<div class="gantt-row" data-node-id="${e(x.id)}"><div class="gantt-label"><small>${e(x.group)}</small><b>${e(x.name)}</b><span>${e(x.status.text)}｜${dueNames[x.dueType]}</span><span class="gantt-dates">基準起始 ${fmt(x.baselineStart)} → ${fmt(x.baselineDue)}</span><span class="gantt-dates">目前起始 ${fmt(x.forecastStart)} → ${fmt(x.forecastDue)}</span></div><div class="gantt-track">${bar(x.baselineStart,x.baselineDue,'baseline')}${bar(x.forecastStart,x.forecastDue,`forecast ${x.status.cls}`)}${x.actualApproval ? `<span class="gantt-milestone ${x.effectiveApproval ? 'tl-done' : 'tl-normal'}" title="核定 ${fmt(x.actualApproval)}" style="left:${pos(x.actualApproval)}%"></span>` : ''}</div></div>`).join('')}<div class="gantt-legend"><span><i class="legend-base"></i>管理基準</span><span><i class="legend-forecast"></i>目前提送預估／實際</span><span>菱形：登錄核定日；提送期限與審查目標分開判讀。</span></div>`);
}

export function renderModel(model,{readOnly,catalog}) {
  for (const id of ['transferControl','transferControlLink']) {
    const element=$(id);
    if (element) element.hidden=model.project.id !== 'north';
  }
  renderForms(model,readOnly,catalog);
  for (const [id,markup] of Object.entries(tableMarkup(model,!readOnly))) html(id,markup);
  renderDashboard(model);renderTimeline(model);
  text('dataWarnings',model.summary.warnings.join('；'));
  document.body.classList.toggle('view-mode',readOnly);
  document.querySelectorAll('input,textarea,select').forEach(input=>{input.disabled=readOnly && input.id !== 'projectSelect';});
}

