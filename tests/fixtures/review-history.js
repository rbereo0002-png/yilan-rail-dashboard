// Minimal historical review test scenarios, using dates and references already present in the public tests.
const northRiskA={
  "currentVersion": "A",
  "currentDue": "2026-11-17",
  "currentSubmittedDate": "2026-11-16",
  "history": [],
  "contractDue": "2026-11-17",
  "activeReview": {
    "type": "agency-opinions",
    "status": "A版已函送各單位審查",
    "dueDate": "2026-11-26",
    "deadlineConfirmed": true,
    "completedDate": "",
    "issuedDate": "2026-11-17",
    "referenceNumber": "鐵道東土字第1150005284號",
    "evidenceStatus": "issued",
    "source": "1150005284號書函（歷史測試情境）",
    "linkedControlId": "north-risk-plan-A-review-1151126"
  }
};
const northRiskAControl={
  "id": "north-risk-plan-A-review-1151126",
  "category": "審查追蹤（非KPI）",
  "name": "北段A版風險評估會審（歷史測試）",
  "targetDate": "2026-11-26",
  "internalTargetDate": "",
  "scope": "北段",
  "status": "已正式函送審查",
  "actualDate": "",
  "actualNote": "",
  "note": "",
  "source": "歷史測試情境"
};
const southB={
  "execPlan": {
    "currentVersion": "B",
    "currentDue": "2026-11-23",
    "currentStatus": "待提送B版",
    "history": [
      {
        "version": "A",
        "submittedDate": "2026-10-30",
        "reviewLetterDate": "2026-11-12",
        "reviewLetterNumber": "函稿（待確認）",
        "outcome": "需修正"
      }
    ]
  },
  "surveyPlan": {
    "currentVersion": "B",
    "currentDue": "2026-11-23",
    "currentStatus": "待提送B版",
    "history": [
      {
        "version": "A",
        "submittedDate": "2026-10-30",
        "reviewLetterDate": "2026-11-12",
        "reviewLetterNumber": "函稿（待確認）",
        "outcome": "需修正"
      }
    ]
  },
  "geoPlan": {
    "currentVersion": "B",
    "currentDue": "2026-11-23",
    "currentStatus": "待提送B版",
    "history": [
      {
        "version": "A",
        "submittedDate": "2026-10-30",
        "reviewLetterDate": "2026-11-12",
        "reviewLetterNumber": "函稿（待確認）",
        "outcome": "需修正"
      }
    ]
  },
  "utilityPlan": {
    "currentVersion": "B",
    "currentDue": "2026-11-23",
    "currentStatus": "待提送B版",
    "history": [
      {
        "version": "A",
        "submittedDate": "2026-10-30",
        "reviewLetterDate": "2026-11-12",
        "reviewLetterNumber": "函稿（待確認）",
        "outcome": "需修正"
      }
    ]
  },
  "designRiskPlan": {
    "currentVersion": "B",
    "currentDue": "2026-11-23",
    "currentStatus": "待提送B版",
    "history": [
      {
        "version": "A",
        "submittedDate": "2026-11-02",
        "reviewLetterDate": "2026-11-13",
        "reviewLetterNumber": "函稿（待確認）",
        "outcome": "需修正"
      }
    ]
  }
};
export function withNorthRiskA(project){
  project.versionTracking.designRiskPlan=structuredClone(northRiskA);
  project.kpiControls=project.kpiControls.filter(x=>x.id!==northRiskAControl.id && !/^north-risk-plan-[B-Z]-review-/.test(x.id));
  project.kpiControls.push(structuredClone(northRiskAControl));
  return project;
}
export function withSouthB(project){project.versionTracking=structuredClone(southB);return project;}
