import {ProjectStore} from './store.js?v=20261217-payment-confirmation';
import {calculateModel} from './model.js?v=20261217-payment-confirmation';
import {todayLocal, signingState, SIGN_DATE_WARNING} from './dates.js';
import {renderModel, renderNavigation, exportHTML} from './views.js?v=20261217-payment-confirmation';

const $ = id => document.getElementById(id);
let store, model, lastDownloadURL;
const dateKeys = new Set(['noticeDate','pccDate','tenderApprovalDate','allWorksAwardDate','allWorksCloseDate']);
const milestoneKeys = new Set(['awardDate','evaluationDate','workStartDate','signDate','actualSignDate']);
const subsystems=new Set(['overview','schedule','review','kpi','payment','transfer']);
let activeSubsystem='overview';
function setSubsystem(next){
  if(!subsystems.has(next))return;
  if(next==='transfer' && store?.project?.id!=='north')next='overview';
  activeSubsystem=next;
  for(const section of document.querySelectorAll('section[data-subsystem]')){
    const show=section.dataset.subsystem===next;
    section.hidden=!show || section.id==='supervisionSection';
  }
  for(const button of document.querySelectorAll('[data-module]')){
    button.hidden=button.dataset.module==='transfer' && store?.project?.id!=='north';
    const selected=button.dataset.module===next;
    button.classList.toggle('is-active',selected);
    button.setAttribute('aria-pressed',String(selected));
  }
}

async function loadJSON(path) {
  const response = await fetch(path,{cache:'no-store'});
  if (!response.ok) throw new Error(`HTTP ${response.status}：${path}`);
  return response.json();
}
function showState() {
  document.querySelector('.grid').hidden = !store.project;
  $('appStatus').textContent = store.loading ? '載入標段中…' : [store.error,store.notice,store.project && store.dirty.has(store.project.id) ? '目前標段有未儲存修改；切換標段時保留本次工作草稿。' : ''].filter(Boolean).join(' ');
  document.querySelectorAll('input,textarea,select').forEach(input=>{
    input.disabled = input.id !== 'projectSelect' && (store.loading || store.readOnly);
  });
  document.querySelectorAll('[data-action]').forEach(button=>{
    button.disabled = store.loading && !['view'].includes(button.dataset.action);
  });
}
function refresh() {
  if (store.project && !store.loading) {
    model = calculateModel(store.project,todayLocal());
    renderModel(model,{readOnly:store.readOnly,catalog:store.catalog});
    setSubsystem(activeSubsystem);
  }
  showState();
}
function fail(error) {
  store.error=error.message;
  if (model) renderModel(model,{readOnly:store.readOnly,catalog:store.catalog});
  showState();
}
function download(content,name,type) {
  if (lastDownloadURL) URL.revokeObjectURL(lastDownloadURL);
  lastDownloadURL=URL.createObjectURL(new Blob([content],{type}));
  const anchor=document.createElement('a');anchor.href=lastDownloadURL;anchor.download=name;
  document.body.append(anchor);anchor.click();anchor.remove();
}
async function action(name) {
  if (!store) return;
  if (store.loading && name !== 'view') return;
  if (['save','reset','import','json','add-package'].includes(name)) return;
  if (name === 'view') return; // Assistant-managed read-only mode.
  if (!store.project) return;
  if (name === 'recalc') refresh();
  else if (name === 'add-package' && !store.readOnly) store.edit(p=>{
    const stamp=Date.now().toString(36);
    p.constructionPackages.push({id:`pkg-${stamp}`,code:'',name:'',scope:'',plannedTenderDate:'',actualAwardDate:''});
  });
  else if (name === 'save' && !store.readOnly) await store.save();
  else if (name === 'reset' && !store.readOnly && confirm('放棄目前未儲存的修改並重新載入中央資料？')) await store.reset();
  else if (name === 'json' && !store.readOnly) download(JSON.stringify(store.project,null,2),`${store.project.id}.json`,'application/json;charset=utf-8');
  else if (name === 'import' && !store.readOnly) $('importFile').click();
  else if (name === 'excel') {
    refresh();
    download('\ufeff'+exportHTML(model),`宜蘭高架_${store.project.name}_履約付款管制_${model.today}.xls`,'application/vnd.ms-excel;charset=utf-8');
  } else if (name === 'print') {refresh();window.print();}
  else if (name === 'schedule') {setSubsystem('schedule');$('scheduleTable').scrollIntoView({behavior:'smooth'});}
  else if (name === 'payment') {setSubsystem('payment');$('paymentTable').scrollIntoView({behavior:'smooth'});}
}
async function init() {
  const catalog=await loadJSON('projects.json');
  // No browser persistence or public write API. Data are a read-only GitHub
  // publication of the centrally maintained database, released after review.
  try { for(const id of ['north','south'])window.localStorage.removeItem('yilan-dashboard-'+id);
        window.localStorage.removeItem('yilan-dashboard-last-project'); } catch {}
  store=new ProjectStore({catalog,loader:loadJSON,storage:null,readOnly:true,onChange:refresh});
  renderNavigation(catalog,catalog.defaultProject);
  document.addEventListener('click',event=>{
    const tab=event.target.closest('[data-module]');
    if(tab){setSubsystem(tab.dataset.module);return;}
    const transferLink=event.target.closest('#transferControlLink');
    if(transferLink){event.preventDefault();setSubsystem('transfer');return;}
    const project=event.target.closest('[data-project]');
    if (project) {void store.select(project.dataset.project).catch(fail);return;}
    const quickFilter=event.target.closest('[data-quick-filter]');
    if (quickFilter) {
      document.querySelectorAll('[data-quick-filter]').forEach(x=>x.classList.toggle('active',x===quickFilter));
      refresh();return;
    }
    const clearRow=event.target.closest('[data-clear-row]');
    if (clearRow && !store.readOnly && !store.loading) {
      const row=clearRow.dataset.clearRow;
      if (confirm('清除這項成果的實際提送日與實際核定日？')) {
        store.edit(p=>{p.rows[`${row}_submit`]='';p.rows[`${row}_approval`]='';});
      }
      return;
    }
    const removePackage=event.target.closest('[data-remove-package]');
    if (removePackage && !store.readOnly && !store.loading) {
      store.edit(p=>{p.constructionPackages=p.constructionPackages.filter(x=>x.id!==removePackage.dataset.removePackage);});
      return;
    }
    const button=event.target.closest('[data-action]');
    if (button) void action(button.dataset.action).catch(fail);
  });
  document.addEventListener('change',event=>{
    const input=event.target;
    if (input.id === 'projectSelect') {void store.select(input.value).catch(fail);return;}
    if (input.id === 'importFile') {
      const file=input.files?.[0];input.value='';
      const request=store.request;
      if (file) void file.text().then(text=>{if (request===store.request)return store.importProject(JSON.parse(text));}).catch(fail);
      return;
    }
    if (store.readOnly || store.loading) return;
    if (input.id === 'actualSignDate') {
      input.max=todayLocal();
      if (signingState(input.value,input.max).future) {
        input.setCustomValidity(SIGN_DATE_WARNING);input.reportValidity();
        input.setCustomValidity('');
        fail(new Error(SIGN_DATE_WARNING));return;
      }
    }
    if ((input.dataset.insuranceId || input.dataset.reportMonth) && ['submitDate','reviewDate','revisionRequestDate','resubmitDate','approvalDate','renewalSubmitDate'].includes(input.dataset.recordField) && input.value>todayLocal()) {
      fail(new Error('實際辦理日期不得晚於今日'));refresh();return;
    }
    if (input.dataset.revisionId && input.dataset.revisionField === 'currentSubmittedDate' && input.value > todayLocal()) {fail(new Error('實際送審日不得晚於今日'));refresh();return;}
    if (input.dataset.row && ['submit','approval'].includes(input.dataset.kind) && input.value && input.value > todayLocal()) {
      const message='實際提送日／實際核定日不得晚於今日。';
      input.setCustomValidity(message);input.reportValidity();input.setCustomValidity('');
      fail(new Error(message));refresh();return;
    }
    if (input.dataset.kpiId && input.dataset.kpiField === 'actualDate' && input.value && input.value > todayLocal()) {
      const message='管制事項實際完成日不得晚於今日。';
      input.setCustomValidity(message);input.reportValidity();input.setCustomValidity('');
      fail(new Error(message));refresh();return;
    }
    try {
      store.edit(p=>{
        if (input.dataset.revisionId) {
          const item=p.versionTracking?.[input.dataset.revisionId];
          if(item){
            const field=input.dataset.revisionField;
            if(field==='currentVersion' && input.value && input.value!==item.currentVersion){
              item.history ||= [];
              item.history.push({version:item.currentVersion,submittedDate:item.currentSubmittedDate||'',reviewLetterDate:'',reviewLetterNumber:'',outcome:item.currentStatus||'前版已結束',source:'管制系統版本進版歷程',dueDate:item.currentDue||''});
              item.currentVersion=input.value;
              item.currentDue='';
              item.currentSubmittedDate='';
              item.currentStatus='待確認新版送審期限';
            }else {
              item[field]=input.value;
              if(field==='currentSubmittedDate')item.currentStatus=input.value?'已提送／待審查':'待提送'+item.currentVersion+'版';
              if(field==='currentDue' && !item.currentSubmittedDate)item.currentStatus='待提送'+item.currentVersion+'版';
            }
          }
        } else if (input.dataset.insuranceId) {
          const item=p.insuranceRecords.find(x=>x.id===input.dataset.insuranceId);if(item)item[input.dataset.recordField]=input.value;
        } else if (input.dataset.reportMonth) {
          p.monthlyReports[input.dataset.reportMonth] ||= {};
          p.monthlyReports[input.dataset.reportMonth][input.dataset.recordField]=input.value;
        } else if(input.dataset.reportConfig) {
          p.monthlyReportConfig[input.dataset.reportConfig]=input.value;
        } else if(input.dataset.calendarField) {
          p.settings[input.dataset.calendarField]=input.value.split(/[\s,，]+/).filter(Boolean);
        } else if (input.dataset.packageId) {
          const pkg=p.constructionPackages.find(x=>x.id===input.dataset.packageId);
          if (pkg) pkg[input.dataset.packageField]=input.value;
        } else if (input.dataset.kpiId) {
          const item=p.kpiControls.find(x=>x.id===input.dataset.kpiId);
          if (item) {
            const target=input.dataset.childId ? item.children.find(x=>x.id===input.dataset.childId) : item;
            if (target) target[input.dataset.kpiField]=input.value;
          }
        } else if (input.dataset.specialId) {
          const item=p.specialDeliverables.find(x=>x.id===input.dataset.specialId);
          if (item) item[input.dataset.specialField]=input.value;
        } else if (input.dataset.row) {
          const {row,kind}=input.dataset;p.rows[`${row}_${kind}`]=input.value;
          const node=model.schedule.model[row];
          if (kind === 'approval' && node.dateField) p.dates[node.dateField]=input.value;
        } else if (input.dataset.budget) p.contract[input.dataset.budget]=Number(input.value);
        else if (input.dataset.notice) p.notices[input.dataset.notice]=input.value;
        else if (milestoneKeys.has(input.id)) p.milestones[input.id]=input.value;
        else if (dateKeys.has(input.id)) {
          p.dates[input.id]=input.value;
          const node=model.schedule.list.find(x=>x.dateField === input.id);
          if (node) p.rows[`${node.id}_approval`]=input.value;
        } else if (input.id === 'pcmDays') p.settings.pcmDays=Number(input.value);
        else if (input.id === 'payMode') p.settings.payWorkdays=Number(input.value);
        else if (input.id === 'forecastMode') p.settings.forecastMode=input.value;
        else if (input.id === 'holidays') p.settings.holidays=input.value.split(/[\s,;]+/).filter(Boolean);
        else if (input.id === 'soilWaterEnabled') p.settings.enabledRules.soilWaterPlan=input.checked;
      });
    } catch (error) {fail(error);}
  });
  window.addEventListener('beforeunload',event=>{if (store.dirty.size) {event.preventDefault();event.returnValue='';}});
  window.addEventListener('pagehide',()=>{if(lastDownloadURL)URL.revokeObjectURL(lastDownloadURL);});
  window.addEventListener('focus',()=>{if(model && model.today !== todayLocal() && !store.loading)refresh();});
  await store.select(catalog.defaultProject);
  store.notice='資料由中央資料庫維護；目前顯示已發布的唯讀快照，修改請由承辦資料審查後統一登錄。';
  showState();
}
init().catch(error=>{$('appStatus').textContent='載入失敗：'+error.message;});

