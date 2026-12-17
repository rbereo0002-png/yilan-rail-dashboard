import {loadPublishedProject} from './public-progress.js?v=20261217-payment-confirmation';
import {YilanRules} from './rules.js';
import {validDate} from './dates.js';

const object = value => value && typeof value === 'object' && !Array.isArray(value);
const dateFields = ['noticeDate','pccDate','tenderApprovalDate','allWorksAwardDate','allWorksCloseDate','supervisionStart','constructionStart','constructionEnd','constructionClose'];
export function normalizeProject(input, expectedId) {
  if (!object(input) || !['north','south'].includes(input.id) || (expectedId && input.id !== expectedId)) throw new Error('專案 JSON 的標段不符');
  const p = structuredClone(input);
  if (!object(p.budget)) throw new Error('缺少預算資料');
  for (const key of ['milestones','settings','contract','dates','rows','notices']) {
    if (p[key] != null && !object(p[key])) throw new Error(`${key} 必須為物件`);
    p[key] ||= {};
  }
  p.migrationWarnings = Array.isArray(p.migrationWarnings) ? p.migrationWarnings.filter(x=>typeof x === 'string') : [];
  p.constructionPackages = Array.isArray(p.constructionPackages) ? p.constructionPackages : [];
  p.constructionPackages = p.constructionPackages.map((item,index) => {
    if (!object(item)) throw new Error(`施工分標第 ${index + 1} 筆必須為物件`);
    const pkg = {
      id:String(item.id || `pkg-${index + 1}`),
      code:String(item.code || ''),
      name:String(item.name || ''),
      scope:String(item.scope || ''),
      plannedTenderDate:item.plannedTenderDate || '',
      actualAwardDate:item.actualAwardDate || ''
    };
    if (pkg.plannedTenderDate && !validDate(pkg.plannedTenderDate)) throw new Error(`施工分標預定招標日期格式錯誤：${pkg.code || pkg.id}`);
    if (pkg.actualAwardDate && !validDate(pkg.actualAwardDate)) throw new Error(`施工分標決標日期格式錯誤：${pkg.code || pkg.id}`);
    return pkg;
  });
  p.specialDeliverables = Array.isArray(p.specialDeliverables) ? p.specialDeliverables : [];
  p.specialDeliverables = p.specialDeliverables.map((item,index) => {
    if (!object(item)) throw new Error(`標段特有子成果第 ${index + 1} 筆必須為物件`);
    const deliverable = {
      id:String(item.id || `special-${index + 1}`),
      parentRule:String(item.parentRule || ''),
      name:String(item.name || ''),
      actualSubmitDate:item.actualSubmitDate || '',
      actualApprovalDate:item.actualApprovalDate || '',
      note:String(item.note || '')
    };
    if (!deliverable.parentRule) throw new Error(`標段特有子成果缺少所屬主成果：${deliverable.name || deliverable.id}`);
    if (deliverable.actualSubmitDate && !validDate(deliverable.actualSubmitDate)) throw new Error(`子成果提送日期格式錯誤：${deliverable.name}`);
    if (deliverable.actualApprovalDate && !validDate(deliverable.actualApprovalDate)) throw new Error(`子成果核定日期格式錯誤：${deliverable.name}`);
    return deliverable;
  });
  p.insuranceRecords = Array.isArray(p.insuranceRecords) ? p.insuranceRecords.map(x=>({...x})) : [
    {id:'professional',name:'工程師／建築師專業責任險',coverageStart:p.milestones?.workStartDate || '',note:'投保後保單及收據送審；審查完成後仍須追蹤續保。'},
    {id:'employer',name:'雇主意外責任險',coverageStart:p.milestones?.workStartDate || '',note:'依契約核對保額、自負額及被保險人。'}
  ];
  for (const item of p.insuranceRecords) {
    if (!item.id || !item.name) throw new Error('保險缺少名稱或識別碼');
    for (const key of ['coverageStart','coverageEnd','submitDate','approvalDate','renewalSubmitDate']) {
      item[key] ||= ''; if (item[key] && !validDate(item[key])) throw new Error(`保險日期錯誤：${key}`);
    }
    if(item.coverageStart && item.coverageEnd && item.coverageEnd<item.coverageStart) throw new Error('保險截止日不得早於起保日');
  }
  p.monthlyReportConfig ||= {firstMonth:'',lastMonth:'',calendarConfirmedThrough:'',note:''};
  for(const key of ['firstMonth','lastMonth','calendarConfirmedThrough']) {
    if(p.monthlyReportConfig[key] && !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.monthlyReportConfig[key])) throw new Error('月報月份格式錯誤');
  }
  if(p.monthlyReportConfig.lastMonth && p.monthlyReportConfig.firstMonth>p.monthlyReportConfig.lastMonth) throw new Error('月報結束月不得早於首期');
  p.monthlyReports = object(p.monthlyReports) ? p.monthlyReports : {};
  for (const [month,item] of Object.entries(p.monthlyReports)) {
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !object(item)) throw new Error('月報紀錄格式錯誤');
    for(const key of ['dueOverride','submitDate','reviewDate','revisionRequestDate','resubmitDate','approvalDate']) if(item[key] && !validDate(item[key])) throw new Error(`月報日期錯誤：${month}`);
  }
  p.kpiControls = Array.isArray(p.kpiControls) ? p.kpiControls : [];
  p.kpiControls = p.kpiControls.map((item,index) => {
    if (!object(item)) throw new Error(`KPI管制項目第 ${index + 1} 筆必須為物件`);
    const control = {
      id:String(item.id || `kpi-${index + 1}`),
      category:String(item.category || 'KPI管制'),
      children:Array.isArray(item.children) ? item.children.map(child=>({...child, actualDate:child.actualDate || '', actualNote:String(child.actualNote || '')})) : [],
      name:String(item.name || ''),
      targetDate:item.targetDate || '',
      internalTargetDate:item.internalTargetDate || '',
      source:String(item.source || ''),
      scope:String(item.scope || ''),
      status:String(item.status || ''),
      actualDate:item.actualDate || '',
      actualNote:String(item.actualNote || ''),
      lastProgressDate:item.lastProgressDate || '',
      progressStage:String(item.progressStage || ''),
      progressEvidence:String(item.progressEvidence || ''),
      closedDate:item.closedDate || '',
      reviewCompletedDate:item.reviewCompletedDate || '',
      reviewOutcome:String(item.reviewOutcome || ''),
      followUpControlId:String(item.followUpControlId || ''),
      note:String(item.note || '')
    };
    for (const child of control.children) {
      if (!child.id || !child.name) throw new Error('子清單缺少名稱或識別碼');
      if (child.actualDate && !validDate(child.actualDate)) throw new Error('子清單完成日期格式錯誤');
    }
    if (!control.name) throw new Error(`KPI管制項目第 ${index + 1} 筆缺少名稱`);
    if (control.targetDate && !validDate(control.targetDate)) throw new Error(`KPI管制日期格式錯誤：${control.name}`);
    for(const dateKey of ['closedDate','reviewCompletedDate']) if(control[dateKey] && !validDate(control[dateKey])) throw new Error(`KPI管制${dateKey}日期格式錯誤：${control.name}`);
    if (control.internalTargetDate && !validDate(control.internalTargetDate)) throw new Error(`KPI局內管控日期格式錯誤：${control.name}`);
    if (control.actualDate && !validDate(control.actualDate)) throw new Error(`KPI實際完成日期格式錯誤：${control.name}`);
    if (control.lastProgressDate && !validDate(control.lastProgressDate)) throw new Error(`管制事項實際辦理日期格式錯誤：${control.name}`);
    return control;
  });
  const date = (obj,key) => {
    obj[key] ??= '';
    if (obj[key] !== '' && !validDate(obj[key])) throw new Error(`日期格式錯誤：${key}`);
  };
  for (const key of ['signDate','actualSignDate','workStartDate','awardDate','evaluationDate','negotiationDate']) date(p.milestones,key);
  for (const key of dateFields) date(p.dates,key);
  for (const key of Object.keys(p.rows)) if (/_submit$|_approval$/.test(key)) date(p.rows,key);
  for (const key of Object.keys(p.notices)) date(p.notices,key);
  for (const rule of YilanRules.getRules(p.id, {enabledRules:{soilWaterPlan:true}})) {
    if (rule.triggerType !== 'externalDate') continue;
    const key = `${rule.id}_approval`, legacy = p.dates[rule.dateField] || '';
    if (p.rows[key] && legacy && p.rows[key] !== legacy) {
      const warning = `${rule.name}有兩個日期，採用成果表核定日；舊值已保留於 legacyDateConflicts。`;
      if (!p.migrationWarnings.includes(warning)) p.migrationWarnings.push(warning);
      p.legacyDateConflicts = {...p.legacyDateConflicts, [rule.dateField]:legacy};
    }
    p.rows[key] = p.rows[key] || legacy;
    p.dates[rule.dateField] = p.rows[key];
  }
  p.settings = {pcmDays:30,payWorkdays:30,forecastMode:'budget',holidays:[],...p.settings};
  for (const key of ['pcmDays','payWorkdays']) {
    const n = Number(p.settings[key]);
    if (!Number.isInteger(n) || n < 0 || n > 3650) throw new Error(`${key} 必須為 0–3650 的整數`);
    p.settings[key] = n;
  }
  if (!['budget','contract'].includes(p.settings.forecastMode)) throw new Error('估算模式錯誤');
  if (!Array.isArray(p.settings.workingDates || []) || (p.settings.workingDates || []).some(d => !validDate(d))) throw new Error('補班日期請使用 YYYY-MM-DD');
  if (!Array.isArray(p.settings.holidays) || p.settings.holidays.some(d => !validDate(d))) throw new Error('非工作日請使用 YYYY-MM-DD');
  for (const key of ['survey','geo','utility','land','design','supervision']) {
    for (const source of ['budget','contract']) {
      p[source][key] ??= p.budget[key] ?? 0;
      if (!Number.isFinite(Number(p[source][key])) || Number(p[source][key]) < 0) throw new Error(`${key} 金額無效`);
      p[source][key] = Number(p[source][key]);
    }
  }
  if (p.settings.enabledRules != null && !object(p.settings.enabledRules)) throw new Error('條件式啟用設定必須為物件');
  p.settings.enabledRules = {soilWaterPlan:false,...p.settings.enabledRules};
  if (typeof p.settings.enabledRules.soilWaterPlan !== 'boolean') throw new Error('水保啟用設定必須為布林值');
  p.schemaVersion = 2;
  return p;
}

export class ProjectStore {
  constructor({catalog, loader, storage, saver=null, onChange = () => {}, readOnly = false}) {
    Object.assign(this,{catalog,loader,storage,saver,onChange,readOnly});
    this.project = null; this.loading = false; this.error = ''; this.notice = '';
    this.amountBaselines = new Map();
    this.request = 0; this.drafts = new Map(); this.dirty = new Set();
  }
  rememberAmounts(remote) {
    const confirmed = remote.kpiControls.some(x => x.id === `${remote.id}-contract-budget-confirmation-1151019` && x.actualDate);
    if (confirmed) this.amountBaselines.set(remote.id, {budget:structuredClone(remote.budget),contract:structuredClone(remote.contract)});
    else this.amountBaselines.delete(remote.id);
  }
  protectAmounts(data) {
    const baseline = this.amountBaselines.get(data.id);
    if (!baseline) return data;
    const next = structuredClone(data);
    next.budget = structuredClone(baseline.budget);
    next.contract = structuredClone(baseline.contract);
    next.amountsLocked = true;
    return next;
  }
  key(id) { return `yilan-dashboard-${id}`; }
  emit() { this.onChange(this); }
  async setReadOnly(readOnly) {
    const id = this.project?.id || this.selectedId || this.catalog.defaultProject;
    this.readOnly = readOnly;
    // Never present an editing draft as remote public data if the remote fetch fails.
    this.project = null;
    return this.select(id);
  }
  async select(id, {remoteOnly = false} = {}) {
    const entry = this.catalog.projects.find(p => p.id === id);
    if (!entry) { this.error = '找不到標段'; this.emit(); return false; }
    this.selectedId = id;
    const request = ++this.request;
    this.loading = true; this.error = ''; this.notice = ''; this.emit();
    try {
      let data;
      if (!this.readOnly && !remoteOnly && this.drafts.has(id)) data = this.drafts.get(id);
      else {
        data = normalizeProject(await loadPublishedProject(entry,this.loader), id);
        if (request !== this.request) return false;
        this.rememberAmounts(data);
      }
      if (request !== this.request) return false;
      this.project = normalizeProject(this.protectAmounts(data), id);
      if (!this.readOnly) this.drafts.set(id,this.project);
      this.loading = false;
      this.emit(); return true;
    } catch (error) {
      if (request !== this.request) return false;
      this.loading = false; this.error = `載入失敗：${error.message}`; this.emit(); return false;
    }
  }
  edit(mutator) {
    if (this.readOnly || this.loading || !this.project) return false;
    const next = structuredClone(this.project);
    mutator(next);
    this.project = normalizeProject(this.protectAmounts(next),this.project.id);
    this.drafts.set(this.project.id,this.project); this.dirty.add(this.project.id);
    this.error = ''; this.emit(); return true;
  }
  async importProject(data) {
    if (this.readOnly || this.loading) return false;
    let project = normalizeProject(data);
    if (!this.catalog.projects.some(p => p.id === project.id)) throw new Error('匯入標段不在專案清單');
    const request = ++this.request;
    const entry = this.catalog.projects.find(p => p.id === project.id);
    const remote = normalizeProject(await loadPublishedProject(entry,this.loader), project.id);
    if (request !== this.request || this.readOnly) return false;
    this.rememberAmounts(remote);
    project = normalizeProject(this.protectAmounts(project),project.id);
    this.project = project; this.drafts.set(project.id,project); this.dirty.add(project.id);
    this.error = ''; this.emit(); return true;
  }
  async save(){
    if(this.readOnly || this.loading || !this.project)return false;
    if(!this.saver)throw new Error('中央資料庫未啟用，不可寫入');
    const id=this.project.id;
    const revision=await this.saver(structuredClone(this.project));
    this.dirty.delete(id);
    this.notice='中央資料庫已更新至第 '+revision+' 版';
    this.emit();
    return true;
  }
  async reset() {
    if (this.readOnly || !this.project || this.loading) return;
    const id = this.project.id;
    // Do not erase the saved copy until the remote replacement loads successfully.
    if (await this.select(id,{remoteOnly:true})) {
      this.dirty.delete(id); this.emit();
    }
  }
}
