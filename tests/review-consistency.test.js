import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeProject} from '../store.js';
import {calculateModel} from '../model.js';
import {tableMarkup} from '../views.js';
import {withNorthRiskA,withSouthB} from './fixtures/review-history.js';
const get=id=>normalizeProject(JSON.parse(readFileSync(new URL('../data/'+id+'.json',import.meta.url),'utf8')),id);
const m=(id,date='2026-11-19')=>calculateModel(get(id),date);
const historicalNorth=(date='2026-11-19')=>calculateModel(withNorthRiskA(get('north')),date);

test('north A-version risk: 11/16 received, 11/17 contract deadline, 11/26 opinions are three distinct fields',()=>{
 const model=historicalNorth();
 const review=model.currentReviews.find(x=>x.id==='designRiskPlan');
 assert.ok(review);
 assert.equal(review.version,'A');
 assert.equal(review.submitted,'2026-11-16');
 assert.equal(review.contractDue,'2026-11-17');
 assert.equal(review.actionDue,'2026-11-26');
 assert.match(review.label,/已函送各單位審查/);
 assert.equal(review.overdueDays,0);
 assert.equal(review.actionOverdueDays,0);
 assert.match(review.actionSource,/1150005284號書函/);
 assert.equal(model.project.versionTracking.designRiskPlan.activeReview.evidenceStatus,'issued');
 assert.equal(model.project.versionTracking.designRiskPlan.activeReview.issuedDate,'2026-11-17');
 assert.ok(model.dashboard.reviewActionItems.some(x=>x.id==='designRiskPlan'));
 assert.ok(model.dashboard.workViews.due14.some(x=>x.reviewId==='designRiskPlan'));
 assert.ok(model.dashboard.executiveItems.some(x=>x.reviewId==='designRiskPlan'));
 assert.ok(model.dashboard.executiveDue14>=1);
 const legacy=model.kpiControls.find(x=>x.id==='north-risk-plan-A-review-1151126');
 assert.equal(legacy.linkedReview,true);
 assert.equal(model.kpiSummary.total,model.kpiControls.length-1);
 assert.ok(!model.dashboard.executiveItems.some(x=>x.id===legacy.id));
 const table=tableMarkup(model,false).revisionTrackingTable;
 assert.match(table,/2026\/11\/26/);
 assert.match(table,/2026\/11\/16/);
 assert.match(table,/2026\/11\/17/);
});

test('once north review opinion is due, expiry counts only as review, not contract or management KPI',()=>{
 const model=historicalNorth('2026-11-27');
 const x=model.currentReviews.find(x=>x.id==='designRiskPlan');
 assert.equal(x.actionOverdueDays,1);
 assert.equal(x.overdueDays,0);
 assert.equal(model.dashboard.currentReviewActionOverdueItems.filter(y=>y.id==='designRiskPlan').length,1);
 assert.ok(model.kpiControls.find(y=>y.linkedReview).computedStatus==='逾期');
 assert.ok(model.kpiSummary.overdue<=model.kpiControls.filter(y=>y.computedStatus==='逾期').length-1);
});

test('the submission of an unresolved transfer study or held meeting is not prematurely marked closed',()=>{
 const north=m('north');
 const transfer=north.kpiControls.find(x=>x.id==='north-yilan-hsr-transfer-revised-analysis-1151106');
 assert.ok(transfer.actualMilestoneReached);
 assert.equal(transfer.followUpOpen,false);
 assert.equal(transfer.computedStatus,'已完成');
 assert.ok(!north.dashboard.executiveItems.some(x=>x.id===transfer.id));
 const next=north.kpiControls.find(x=>x.id==='north-yilan-hsr-transfer-revision-1151127');
 assert.equal(next.due,'2026-11-27');
 assert.equal(next.actualDate,'2026-11-26');
 assert.equal(next.actualMilestoneReached,false);
 const after=m('north','2026-12-09');
 const submitted=after.kpiControls.find(x=>x.id===next.id);
 assert.equal(submitted.actualMilestoneReached,true);
 assert.equal(submitted.followUpOpen,true);
 assert.equal(submitted.computedStatus,'後續列管');
 assert.equal(submitted.closedDate,'');
 assert.equal(submitted.children.length,9);
 assert.ok(after.dashboard.executiveItems.some(x=>x.id===submitted.id));
 assert.ok(north.dashboard.executiveItems.some(x=>x.id===next.id));
 const meeting=north.kpiControls.find(x=>x.id==='north-pcm-1151102-meeting');
 assert.equal(meeting.followUpOpen,true);
 assert.notEqual(meeting.computedStatus,'已完成');
});

test('south review B histories retain their current B submission deadline without fabricating agency response deadline',()=>{
 const south=calculateModel(withSouthB(get('south')),'2026-11-19');
 assert.equal(south.currentReviews.length,5);
 for(const review of south.currentReviews){
   assert.equal(review.version,'B');
   assert.equal(review.actionDue,'');
   assert.equal(review.history.length,1);
   assert.equal(review.due,'2026-11-23');
 }
});

test('one agency review response deadline has one consistent current-action ID in both dashboard work streams',()=>{
 const model=historicalNorth();
 const ids=model.dashboard.executiveItems.filter(x=>x.reviewId==='designRiskPlan');
 const work=model.dashboard.workViews.due14.filter(x=>x.reviewId==='designRiskPlan');
 assert.equal(ids.length,1);
 assert.equal(work.length,1);
 assert.equal(ids[0].id,work[0].id);
 assert.equal(ids[0].due,work[0].due);
 assert.equal(ids[0].due,'2026-11-26');
});

test('north issued review confirmation and 11/17 draft are distinct correspondence events',()=>{
 const p=withNorthRiskA(get('north'));
 const issued=p.correspondenceRecords.find(x=>x.id==='north-risk-A-review-user-confirmed-1151126');
 const draft=p.correspondenceRecords.find(x=>x.id==='north-1151117-risk-review-draft');
 assert.ok(issued);
 assert.match(issued.status,/已函送/);
 assert.equal(issued.documentNumber,'鐵道東土字第1150005284號');
 assert.equal(issued.documentDate,'2026-11-17');
 assert.ok(draft);
 assert.match(draft.status,/待決行發文/);
 assert.equal(p.versionTracking.designRiskPlan.activeReview.linkedControlId,'north-risk-plan-A-review-1151126');
});

test('operator completed-control table does not close unresolved transfer or meeting follow-ups',()=>{
 const model=m('north');
 const tables=tableMarkup(model,false);
 assert.match(tables.completedControlTable,/data-kpi-id="north-yilan-hsr-transfer-revised-analysis-1151106"/);
 assert.doesNotMatch(tables.completedControlTable,/data-kpi-id="north-yilan-hsr-transfer-revision-1151127"/);
 assert.match(tables.completedControlTable,/data-kpi-id="north-yilan-hsr-same-platform-meeting"/);
 const early=model.kpiControls.find(x=>x.id==='north-yilan-hsr-same-platform-meeting');
 assert.equal(early.closedDate,'2026-10-19');
 assert.equal(early.computedStatus,'已完成');
 assert.equal(early.followUpControlId,'north-yilan-hsr-transfer-revised-analysis-1151106');
 assert.doesNotMatch(tables.completedControlTable,/north-pcm-1151102-meeting/);
 assert.match(tables.transferControlTable,/同月臺轉乘修正方案比較及下一版資料/);
});
