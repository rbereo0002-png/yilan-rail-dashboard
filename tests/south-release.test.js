import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeProject} from '../store.js';
import {calculateModel} from '../model.js';
import {tableMarkup} from '../views.js';
import {applyPublicProgress,loadPublishedProject} from '../public-progress.js';
const source=()=>JSON.parse(readFileSync(new URL('../data/south.json',import.meta.url),'utf8'));
const summary=()=>JSON.parse(readFileSync(new URL('../data/south-public-progress.json',import.meta.url),'utf8'));
const model=()=>calculateModel(normalizeProject(applyPublicProgress(source(),summary()),'south'),'2026-12-17');
test('south C-edition release has eight independent review items and one current action for each',()=>{
 const p=model();assert.equal(p.currentReviews.length,8);
 assert.ok(p.currentReviews.every(x=>x.version==='C'&&x.submitted==='2026-12-15'&&x.actionDue==='2026-12-23'&&x.actionDeadlineConfirmed&&x.code==='under-review'));
 assert.equal(new Set(p.currentReviews.map(x=>x.id)).size,8);
 assert.ok(p.currentReviews.every(x=>x.overdueDays===0));
 const risk=p.currentReviews.find(x=>x.id==='designRiskPlan');assert.equal(risk.due,'');assert.equal(risk.contractDue,'2026-11-03');
 const ids=p.dashboard.executiveItems.filter(x=>x.reviewId&&p.currentReviews.some(r=>r.id===x.reviewId)).map(x=>x.reviewId);
 assert.equal(new Set(ids).size,ids.length);
 for(const r of p.currentReviews)assert.ok(p.dashboard.workViews.due14.some(x=>x.reviewId===r.id));
 assert.match(tableMarkup(p,false).revisionTrackingTable,/2026\/12\/23/);
});
test('south approved insurance and monthly report do not imply geotechnical closure or approval of C plans',()=>{
 const p=model();assert.equal(p.monthlyReports.find(x=>x.month==='2026-11').status,'已核定／結案');
 assert.ok(p.insuranceControls.every(x=>x.approvalDate==='2026-12-07'));
 assert.ok(p.kpiControls.find(x=>x.id==='south-geo-drilling-access-1151207').computedStatus!=='已完成');
 assert.ok(p.currentReviews.every(x=>!x.approval));
});

test('public progress only overlays approved fields, leaving base data unchanged',async()=>{
 const b=source(),s=summary(),p=applyPublicProgress(b,s);
 for(const k of ['rows','budget','contract','settings','milestones','correspondenceRecords','meetingRecords'])assert.deepEqual(p[k],b[k],k);
 assert.equal(b.versionTracking.execPlan.currentVersion,'B');assert.equal(p.versionTracking.execPlan.currentVersion,'C');
 assert.throws(()=>applyPublicProgress(b,{...s,correspondenceRecords:[]}));
 assert.throws(()=>applyPublicProgress({...b,id:'north'},s));
 assert.deepEqual(await loadPublishedProject({id:'south',data:'base',publicProgress:'data/south-public-progress.json'},async path=>path==='base'?b:s),p);
 const next=structuredClone(b);next.versionTracking.execPlan.currentVersion='D';assert.equal(applyPublicProgress(next,s).versionTracking.execPlan.currentVersion,'D');
});
