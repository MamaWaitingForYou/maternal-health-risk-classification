const form = document.querySelector('#riskForm');
const result = document.querySelector('#result');
const resultBody = document.querySelector('#resultBody');
const historyBody = document.querySelector('#historyBody');
const STORAGE_KEY = 'maternalRiskRecordsV1';
let latestRecord = null;

const values = name => [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(el => el.value);
const number = id => Number(document.querySelector(`#${id}`).value);

function classify(data) {
  const reasons = [];
  const urgent = [];
  let score = 0;

  const urgentNames = {
    bleeding:'질 출혈 또는 양수 유출', breathing:'호흡곤란 또는 흉통',
    pain:'지속되는 심한 복통', headache:'심한 두통 또는 시야 변화',
    movement:'태동 감소 또는 멈춤', swelling:'얼굴·손의 심한 부종'
  };
  data.symptoms.forEach(s => urgent.push(urgentNames[s]));
  if (data.temperature >= 38) urgent.push('38℃ 이상의 발열');
  if (data.systolic >= 160 || data.diastolic >= 110) urgent.push('매우 높은 혈압 측정값');
  if (urgent.length) return { level:'urgent', label:'즉시 진료 필요', score:99, reasons:urgent, action:'지금 즉시 119 또는 산부인과·응급실에 연락하세요. 혼자 이동하지 마세요.' };

  if (data.age >= 35) { score += 2; reasons.push('만 35세 이상'); }
  if (data.age < 20) { score += 1; reasons.push('만 20세 미만'); }
  if (data.systolic >= 140 || data.diastolic >= 90) { score += 4; reasons.push('높은 혈압 측정값'); }
  else if (data.systolic >= 130 || data.diastolic >= 80) { score += 2; reasons.push('주의가 필요한 혈압 측정값'); }
  if (data.bmi >= 30) { score += 2; reasons.push('체질량지수 30 이상'); }
  if (data.glucose && data.glucose >= 140) { score += 3; reasons.push('높은 혈당 입력값'); }
  if (data.history.includes('hypertension')) { score += 2; reasons.push('고혈압 병력'); }
  if (data.history.includes('diabetes')) { score += 2; reasons.push('당뇨병 병력'); }
  if (data.history.includes('renal')) { score += 3; reasons.push('신장·심장질환 병력'); }
  if (data.history.includes('multiple')) { score += 2; reasons.push('다태임신'); }
  if (data.history.includes('previous')) { score += 2; reasons.push('이전 임신 합병증'); }

  if (score >= 6) return {level:'high',label:'신속 상담',score,reasons,action:'가능하면 오늘 산부인과 또는 담당 의료진에게 연락해 입력한 내용을 상담하세요.'};
  if (score >= 3) return {level:'caution',label:'주의 관찰',score,reasons,action:'안정을 취하고 측정값을 다시 확인하세요. 증상이 생기거나 수치가 지속되면 의료진과 상담하세요.'};
  return {level:'normal',label:'일반 관리',score,reasons:reasons.length?reasons:['입력 항목에서 뚜렷한 위험요인이 확인되지 않음'],action:'정기 산전진료를 유지하고 건강정보와 새로운 증상을 계속 기록하세요.'};
}

function getData() {
  const height = number('height');
  return {
    createdAt:new Date().toLocaleString('ko-KR'), age:number('age'), week:number('week'), height,
    weight:number('weight'), bmi:number('weight') / ((height / 100) ** 2), systolic:number('systolic'),
    diastolic:number('diastolic'), temperature:number('temperature'), glucose:number('glucose') || null,
    sleep:number('sleep') || null, medication:document.querySelector('#medication').value.trim(),
    activity:document.querySelector('#activity').value, history:values('history'), symptoms:values('symptom')
  };
}

function show(data, outcome) {
  result.className = `card result level-${outcome.level}`;
  resultBody.innerHTML = `<span class="badge">${outcome.label}</span><h3>${outcome.action}</h3><p>분류에 반영된 주요 항목</p><ul>${outcome.reasons.map(x=>`<li>${x}</li>`).join('')}</ul><p><strong>참고:</strong> BMI ${data.bmi.toFixed(1)} · 혈압 ${data.systolic}/${data.diastolic} mmHg</p>`;
}

function records() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch { return []; } }
function save(data, outcome) { const list=records(); latestRecord={...data,outcome,id:Date.now()}; list.unshift(latestRecord); localStorage.setItem(STORAGE_KEY,JSON.stringify(list.slice(0,30))); renderHistory(); document.querySelector('#printReport').disabled=false; }
function renderHistory() {
  const list=records();
  historyBody.innerHTML = list.length ? list.map(r=>`<tr><td>${r.createdAt}</td><td>${r.week}주</td><td>${r.systolic}/${r.diastolic}</td><td>${r.temperature}℃</td><td>${r.outcome.label}</td><td><button class="mini-button" data-view="${r.id}">보기</button> <button class="mini-button delete-button" data-delete="${r.id}">삭제</button></td></tr>`).join('') : '<tr><td colspan="6">저장된 기록이 없습니다.</td></tr>';
  drawCharts(list);
}

function drawLine(canvasId, datasets) {
  const canvas=document.querySelector(`#${canvasId}`),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height,pad=38;
  ctx.clearRect(0,0,W,H);ctx.strokeStyle='#d9e2ec';ctx.lineWidth=1;
  for(let i=0;i<5;i++){const y=pad+(H-pad*2)*i/4;ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke();}
  const all=datasets.flatMap(d=>d.values).filter(Number.isFinite);
  if(all.length<2){ctx.fillStyle='#657184';ctx.font='14px sans-serif';ctx.fillText('기록이 2개 이상이면 그래프가 표시됩니다.',55,H/2);return;}
  let min=Math.min(...all),max=Math.max(...all);if(min===max){min-=5;max+=5;}const gap=(max-min)*.15;min-=gap;max+=gap;
  datasets.forEach(ds=>{ctx.strokeStyle=ds.color;ctx.lineWidth=3;ctx.beginPath();ds.values.forEach((v,i)=>{const x=pad+(W-pad*2)*(i/Math.max(1,ds.values.length-1)),y=H-pad-(v-min)/(max-min)*(H-pad*2);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();});
  ctx.fillStyle='#657184';ctx.font='12px sans-serif';ctx.fillText(min.toFixed(0),5,H-pad+4);ctx.fillText(max.toFixed(0),5,pad+4);
}
function drawCharts(list){const recent=[...list].slice(0,10).reverse();drawLine('bloodPressureChart',[{values:recent.map(r=>r.systolic),color:'#b42318'},{values:recent.map(r=>r.diastolic),color:'#2e74b5'}]);drawLine('weightChart',[{values:recent.map(r=>r.weight),color:'#237a57'}]);}

form.addEventListener('submit', event => { event.preventDefault(); const data=getData(); const outcome=classify(data); show(data,outcome); save(data,outcome); result.scrollIntoView({behavior:'smooth',block:'start'}); });
form.addEventListener('reset', () => setTimeout(()=>{ result.className='card result empty'; resultBody.textContent='아직 분석된 결과가 없습니다.'; },0));
document.querySelector('#printReport').addEventListener('click',()=>window.print());
historyBody.addEventListener('click',event=>{
  const view=event.target.dataset.view,del=event.target.dataset.delete,list=records();
  if(view){const r=list.find(x=>String(x.id)===view);if(r){latestRecord=r;show(r,r.outcome);document.querySelector('#printReport').disabled=false;result.scrollIntoView({behavior:'smooth'});}}
  if(del&&confirm('이 기록을 삭제할까요?')){localStorage.setItem(STORAGE_KEY,JSON.stringify(list.filter(x=>String(x.id)!==del)));renderHistory();}
});
document.querySelector('#clearHistory').addEventListener('click',()=>{ if(confirm('저장된 기록을 모두 삭제할까요?')){localStorage.removeItem(STORAGE_KEY);renderHistory();} });
document.querySelector('#downloadCsv').addEventListener('click',()=>{
  const list=records(); if(!list.length){alert('내보낼 기록이 없습니다.');return;}
  const rows=[['측정일시','임신주수','혈압','체온','BMI','위험도'],...list.map(r=>[r.createdAt,r.week,`${r.systolic}/${r.diastolic}`,r.temperature,r.bmi.toFixed(1),r.outcome.label])];
  const csv='\ufeff'+rows.map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='임산부_건강위험도_기록.csv'; a.click(); URL.revokeObjectURL(a.href);
});
renderHistory();
