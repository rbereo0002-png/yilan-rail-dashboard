// Read-only, whitelisted public progress overlay. The central database remains the maintenance master.
// Never include a complete database record, correspondence, contract amounts, contacts or source attachments here.
import {validDate} from './dates.js';
const planIds=new Set(['execPlan','surveyPlan','geoPlan','utilityPlan','designRiskPlan','south-design-quality-plan','south-professional-engineer-cert-plan','south-bim-execution-plan']);
const insuranceIds=new Set(['professional','employer']);
const label='已核對之公開管制摘要';
const validMonth=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
const only=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k));
const date=x=>typeof x==='string'&&validDate(x);
function assertSummary(s){
 if(!only(s,['schemaVersion','projectId','revision','asOf','reviews','insurance','monthlyReport','geotechnicalAccess','paymentConfirmations'])||s.schemaVersion!==1||s.projectId!=='south'||!Number.isInteger(s.revision)||s.revision<1||!date(s.asOf)||!Array.isArray(s.reviews)||!Array.isArray(s.insurance)||s.geotechnicalAccess!=='pending')throw new Error('公開進度摘要格式有誤');
 const confirmations=s.paymentConfirmations??[];
 if(!Array.isArray(confirmations)||confirmations.length>1||confirmations.some(x=>!only(x,['paymentId','confirmedDate'])||x.paymentId!=='design-sign'||!date(x.confirmedDate)||x.confirmedDate>s.asOf))throw new Error('公開付款狀態摘要欄位有誤');
 const seen=new Set();
 for(const r of s.reviews){
   if(!only(r,['id','version','submittedDate','revisionDue','revisionDueConfirmed','reviewDue'])||!planIds.has(r.id)||seen.has(r.id)||!/^([A-Z])$/.test(r.version)||!date(r.submittedDate)||!date(r.reviewDue)||r.reviewDue<r.submittedDate||typeof r.revisionDueConfirmed!=='boolean'||(r.revisionDueConfirmed?!date(r.revisionDue):r.revisionDue!==null))throw new Error('公開審查摘要欄位有誤');
   seen.add(r.id);
 }
 if(seen.size!==planIds.size)throw new Error('公開審查摘要項目不完整');
 seen.clear();
 for(const r of s.insurance){if(!only(r,['id','submittedDate','approvedDate'])||!insuranceIds.has(r.id)||seen.has(r.id)||!date(r.submittedDate)||!date(r.approvedDate)||r.approvedDate<r.submittedDate)throw new Error('公開保險摘要欄位有誤');seen.add(r.id);}
 const m=s.monthlyReport;
 if(seen.size!==insuranceIds.size||!only(m,['month','submittedDate','approvedDate'])||!validMonth(m.month)||!date(m.submittedDate)||!date(m.approvedDate)||m.approvedDate<m.submittedDate)throw new Error('公開定期履約摘要欄位有誤');
}
export function applyPublicProgress(base,summary){
 assertSummary(summary);if(base?.id!=='south')throw new Error('公開摘要標段識別錯誤');
 const p=structuredClone(base);
 p.paymentConfirmations=Object.fromEntries((summary.paymentConfirmations||[]).map(x=>[x.paymentId,{status:'paid',confirmedDate:x.confirmedDate}]));
 p.versionTracking??={};
 for(const r of summary.reviews){
   const previous=p.versionTracking[r.id]||{};
   // Do not replace later published approvals or review versions if the base is refreshed.
   if(previous.currentApprovalDate||previous.currentVersion>r.version||previous.currentSubmittedDate>r.submittedDate||previous.activeReview?.issuedDate>summary.asOf)continue;
   if(previous.currentVersion===r.version&&previous.currentSubmittedDate===r.submittedDate&&previous.activeReview?.dueDate>=r.reviewDue)continue;
   const annex=p.specialDeliverables?.find(x=>x.id===r.id);
   const name=annex?.name.replace(/（[A-Z]版）/g,'');
   const history=structuredClone(previous.history||[]);
   if(annex&&!history.length)history.push({version:'A',submittedDate:annex.actualSubmitDate||'',outcome:'已提送'});
   if(!history.some(x=>x.version==='B'))history.push({version:'B',outcome:'前版審查後已辦理修正'});
   p.versionTracking[r.id]={...previous,...(name?{name}:{}),currentVersion:r.version,currentSubmittedDate:r.submittedDate,currentApprovalDate:'',currentReturnedDate:'',currentReturnRef:'',currentDue:r.revisionDue||'',deadlineConfirmed:r.revisionDueConfirmed,returnEvidenceStatus:r.revisionDueConfirmed?'issued':'unverified',currentStatus:r.version+'版已提送／複審中，尚未核定',history,requirement:label+'；原首次提送日及契約期限不變。'+(!r.revisionDueConfirmed?'本版修正提送期限尚未確認。':''),activeReview:{type:'agency-opinions',status:r.version+'版複審中／審查答覆意見待確認',dueDate:r.reviewDue,deadlineConfirmed:true,completedDate:'',issuedDate:summary.asOf,referenceNumber:'',evidenceStatus:'issued',source:label}};
   if(annex){annex.name=name;annex.note=(annex.note||'')+'；目前C版已提送、複審中，尚未核定。';}
 }
 for(const r of summary.insurance){const x=p.insuranceRecords?.find(i=>i.id===r.id);if(x){x.submitDate=x.submitDate||r.submittedDate;x.approvalDate=x.approvalDate||r.approvedDate;}}
 p.monthlyReports??={};const m=summary.monthlyReport;const old=p.monthlyReports[m.month]||{};
 p.monthlyReports[m.month]={...old,submitDate:old.submitDate||m.submittedDate,approvalDate:old.approvalDate||m.approvedDate};
 p.kpiControls??=[];const id='south-geo-drilling-access-1151207';if(!p.kpiControls.some(x=>x.id===id))p.kpiControls.push({id,category:'交辦待辦',name:'補充地質調查進場程序',targetDate:'',internalTargetDate:'',scope:'南段',status:'持續列管／進場條件待完成',actualDate:'',actualNote:'',note:'工作計畫尚待核定，相關進場程序續管。',source:label});
 return p;
}
export async function loadPublishedProject(entry,loader){
 const base=await loader(entry.data);
 if(!entry.publicProgress)return base;
 if(entry.id!=='south'||entry.publicProgress!=='data/south-public-progress.json')throw new Error('未知公開摘要來源');
 return applyPublicProgress(base,await loader(entry.publicProgress));
}
