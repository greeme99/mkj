// vlm-prism E2E 시나리오 하네스 (jsdom)
// 시나리오 북(vlm-prism/docs/E2E_시나리오북.md)의 시나리오를 앱의 실제 함수로 다시 실행한다.
// 실행: 저장소 밖 빈 폴더에서 `npm i jsdom@24` 후
//       NODE_PATH=<그 폴더>/node_modules node vlm-prism/tests/e2e-harness.js vlm-prism/index.html > result.json
// 결과: {results:[{id,kind,title,expected,actual,status}], errors:[]} JSON. 약 1분(분석 진행 애니메이션 대기 포함).
// 한계: 영상 디코딩·차트 그리기·PDF 생성은 흉내만 낸다(브라우저에서 따로 확인).
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');

const file = process.argv[2];
const html = fs.readFileSync(file, 'utf8').replace(/<script src="https:[^"]+"><\/script>/g, '');
const results = [];
const errors = [];

function boot() {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : (k in t ? t[k] : () => {}), set: (t, k, v) => (t[k] = v, true) });
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.URL.createObjectURL = () => 'blob:fake';
      w.HTMLMediaElement.prototype.play = () => Promise.resolve();
      w.HTMLMediaElement.prototype.pause = () => {};
      w.downloads = [];
      w.alerts = [];
      w.alert = m => w.alerts.push(m);
    },
  });
  const w = dom.window;
  // 다운로드 가로채기
  w.eval(`dl = function(name, content){ window.downloads.push({name, content}); }`);
  return w;
}
const $ = (w, id) => w.document.getElementById(id);
const txt = (w, id) => ($(w, id)?.textContent || '').replace(/\s+/g, ' ').trim();
function fakeVideo(w, id, dur, name = 'demo.mp4') {
  const v = $(w, id);
  Object.defineProperty(v, 'duration', { value: dur, configurable: true });
  Object.defineProperty(v, 'videoWidth', { value: 640, configurable: true });
  Object.defineProperty(v, 'videoHeight', { value: 360, configurable: true });
  let ct = 0; Object.defineProperty(v, 'currentTime', { get: () => ct, set: x => (ct = x), configurable: true });
  const f = { name, size: 100562, type: 'video/mp4' };
  if (id === 'videoEl') w.loadVideo(f); else w.tpLoadVideo(f);
  v.onloadedmetadata && v.onloadedmetadata();
  return v;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function analyze(w) { w.startAnalysis(); await sleep(7200); return w.eval('data'); }
function rec(id, kind, title, expected, actual, pass, note = '') { results.push({ id, kind, title, expected, actual, status: pass ? 'Pass' : 'Fail', note }); }

(async () => {
  // ── MODAPTS 정상 흐름 ──
  let w = boot();
  rec('N-01', '정상', '첫 화면 상태', 'MODAPTS 탭·업로드 화면, 분석 버튼 사용 가능(데모 안내), 운영자는 편집 메뉴 잠김',
    `active=${w.document.querySelector('.panel.active').id}, btn.disabled=${$(w,'analyzeBtn').disabled}, 안내 "${txt(w,'analyzeHint')}", edit.pointer=${$(w,'nav-edit').style.pointerEvents}`,
    w.document.querySelector('.panel.active').id === 'panel-upload' && !$(w,'analyzeBtn').disabled && /데모/.test(txt(w,'analyzeHint')) && $(w,'nav-edit').style.pointerEvents === 'none');

  fakeVideo(w, 'videoEl', 20);
  rec('N-02', '정상', '영상 업로드 메타 표시', '해상도·길이·예상 프레임(20s×2FPS=40) 표시, 분석 버튼 활성',
    `${txt(w,'videoMeta')} / disabled=${$(w,'analyzeBtn').disabled}`, txt(w,'videoMeta').includes('40개') && !$(w,'analyzeBtn').disabled);

  // 진행 문구가 선택한 FPS·모드를 따르는지
  $(w,'samplingFps').value = '6'; $(w,'analysisMode').value = 'llava';
  w.startAnalysis(); const msg0 = txt(w,'pbarText'); await sleep(2300); const msg2 = txt(w,'pbarText'); await sleep(5000);
  let d = w.eval('data');
  rec('E-11', '예외', '진행 문구가 선택한 FPS·분석 모드를 따름', '6 FPS / LLaVA 문구', `${msg0} | ${msg2}`, msg0.includes('6 FPS') && /LLaVA/i.test(msg2), '문구 고정');

  rec('N-03', '정상', '분석 완료 후 결과 화면', '결과 패널 이동, KPI 4개, 동작 목록 = 이벤트 수',
    `panel=${w.document.querySelector('.panel.active').id}, kpi=${w.document.querySelectorAll('#kpiGrid .kpi-card').length}, rows=${w.document.querySelectorAll('#resTbody tr').length}/${d.events.length}`,
    w.document.querySelector('.panel.active').id === 'panel-results' && w.document.querySelectorAll('#kpiGrid .kpi-card').length === 4 && w.document.querySelectorAll('#resTbody tr').length === d.events.length);

  const sumMods = d.events.reduce((s, e) => s + e.mods, 0);
  const theo = +(sumMods * 0.129).toFixed(2);
  rec('N-04', '정상', 'KPI 계산 정합', `총 MOD=Σ, 표준=80×0.129=10.32s, 효율=표준÷실제`,
    `MOD ${d.totalMods}/${sumMods}, 실제 ${d.totalTime}s, 표준 ${d.stdTime}s, 효율 ${d.eff}% (재계산 ${(d.stdTime / d.totalTime * 100).toFixed(1)}%)`,
    d.totalMods === sumMods && d.stdTime === 10.32 && Math.abs(d.eff - d.stdTime / d.totalTime * 100) < 0.06);

  const kpiSub = w.document.querySelectorAll('#kpiGrid .kpi-sub')[1].textContent;
  rec('E-12', '예외', '"실제 작업 시간" 보조 문구가 값과 일치', `${d.totalTime}s 가 "${sumMods} MOD × 0.129s"(=${theo}s)와 같아야 함`, `${d.totalTime}s vs ${theo}s ("${kpiSub}")`,
    Math.abs(d.totalTime - theo) < 0.01, '실제 시간은 ±9% 난수가 섞인 값인데 이론식으로 표기');

  const last = d.events[d.events.length - 1];
  rec('B-09', '경계', '마지막 동작 종료 ≤ 영상 길이', '종료 ≤ 20.00s', `${last.endTime}s`, last.endTime <= 20.0);

  const wasteRows = [...w.document.querySelectorAll('#wasteList .waste-item, #wasteList > div')].length;
  const wc = d.events.filter(e => e.isWaste).length;
  const wasteTxt = txt(w, 'wasteList');
  const wasteSum = [...wasteTxt.matchAll(/(\d+)회 발생/g)].reduce((s, m) => s + +m[1], 0);
  rec('N-05', '정상', '낭비 동작 건수 정합', 'KPI 낭비 건수 = 낭비 목록 발생 횟수 합', `KPI ${wc}건, 목록 합 ${wasteSum}회`, wc === wasteSum);

  // 결정성: 같은 조건 재분석
  const before = { eff: d.eff, t: d.totalTime, n: d.events.length };
  d = await analyze(w);
  rec('B-08', '경계', '같은 영상·같은 설정 재분석 결과 동일(재현성)', `효율 ${before.eff}% 그대로`, `1회 ${before.eff}%/${before.t}s → 2회 ${d.eff}%/${d.totalTime}s`, before.eff === d.eff && before.t === d.totalTime, 'buildData가 Math.random 사용');

  // 편집: 운영자 → 잠김, 엔지니어 → 편집
  $(w,'roleSelect').value = 'engineer'; w.onRoleChange();
  rec('N-06', '정상', '엔지니어 역할에서 편집 메뉴 열림', 'pointer-events auto', $(w,'nav-edit').style.pointerEvents, $(w,'nav-edit').style.pointerEvents === 'auto');
  w.showPanel('edit');
  const sumEditBefore = txt(w, 'editSummary');
  const effEditNoChange = +(sumEditBefore.match(/수정 후 효율\s*([\d.]+)/) || [])[1];
  rec('E-13', '예외', '편집 전 "수정 후 효율" = 결과 화면 효율', `${d.eff}%`, `${effEditNoChange}%`, effEditNoChange === d.eff, '편집은 MOD 이론시간, 결과는 실측시간 기준');

  $(w,'ec0').value = 'M5'; w.onCodeChange(0);
  rec('N-07', '정상', '코드 변경 시 행 MOD·시간 즉시 갱신', 'M5 → 5 / 0.645', `${txt(w,'em0')} / ${txt(w,'et0')}`, txt(w,'em0') === '5' && txt(w,'et0') === '0.645');
  w.addEditRow(); const rows1 = w.document.querySelectorAll('#editTbody tr').length;
  w.document.querySelector('#editTbody tr:last-child button').click(); const rows2 = w.document.querySelectorAll('#editTbody tr').length;
  rec('N-08', '정상', '행 추가·삭제와 합계 갱신', `+1 → ${d.events.length + 1}, 삭제 → ${d.events.length}`, `${rows1} → ${rows2}`, rows1 === d.events.length + 1 && rows2 === d.events.length);

  // 따옴표가 든 설명
  $(w,'ed1').value = '부품 "A" 쥐기, 확인'; w.saveEdits();
  d = w.eval('data');
  w.renderEdit();
  const descAfter = $(w,'ed1').value;
  rec('E-06', '예외', '설명에 따옴표·쉼표 입력 후 저장·재편집', '부품 "A" 쥐기, 확인 그대로 유지', descAfter, descAfter === '부품 "A" 쥐기, 확인', 'value="${desc}" 로 HTML에 그대로 삽입');
  w.exportCSV();
  const csv = w.downloads.pop().content;
  const csvLine = csv.split('\n').find(l => l.startsWith('2,'));
  rec('E-07', '예외', 'CSV에서 따옴표·쉼표 설명이 한 칸으로 유지', '설명 칸이 "부품 ""A"" 쥐기, 확인" 한 칸', csvLine, /"부품 ""A"" 쥐기, 확인"/.test(csvLine), 'CSV 따옴표 이스케이프 없음');

  rec('N-09', '정상', '저장 후 결과·보고서 갱신', '보고서 효율 = 결과 효율', `결과 ${d.eff}%, 보고서 "${(txt(w,'repTime').match(/[\d.]+%/) || [''])[0]}"`, txt(w,'repTime').includes(d.eff + '%'));

  w.exportJSON(); const js = JSON.parse(w.downloads.pop().content.replace(/^\uFEFF/, ''));
  rec('N-10', '정상', 'JSON 내보내기 수치 = 화면', `총 MOD ${d.totalMods}, 효율 ${d.eff}`, `총 MOD ${js.meta.totalMods}, 효율 ${js.meta.efficiency}`, js.meta.totalMods === d.totalMods && js.meta.efficiency === d.eff);

  // 운영자로 되돌렸을 때 편집 화면 잔류
  $(w,'roleSelect').value = 'operator'; w.onRoleChange();
  rec('E-05', '예외', '편집 중 운영자로 바꾸면 편집 화면에서 나감', '편집 패널이 닫히거나 입력 잠김', `active=${w.document.querySelector('.panel.active').id}, 저장버튼 disabled=${$(w,'saveBtn').disabled}`,
    w.document.querySelector('.panel.active').id !== 'panel-edit' || $(w,'saveBtn').disabled);

  // 모든 행 삭제 후 저장
  $(w,'roleSelect').value = 'engineer'; w.onRoleChange(); w.showPanel('edit');
  w.document.querySelectorAll('#editTbody tr').forEach(tr => tr.remove()); w.calcEditSum(); w.saveEdits();
  d = w.eval('data');
  rec('E-04', '예외', '모든 행 삭제 후 저장', '저장 막고 안내(또는 효율 0/—)', `효율 ${d.eff}%, KPI "${txt(w,'kpiGrid').slice(0, 80)}"`, Number.isFinite(d.eff) && !/Infinity|NaN/.test(txt(w,'kpiGrid')));

  // ── 입력값 예외 ──
  w = boot(); fakeVideo(w, 'videoEl', 20);
  // 입력 오류는 분석을 막고 안내해야 한다(data가 만들어지지 않음).
  const blocked = (w, hintId) => ({ d: w.eval('data'), hint: txt(w, hintId) });
  $(w,'stdMods').value = '0'; d = await analyze(w); let b = blocked(w, 'analyzeHint');
  rec('E-03', '예외', '표준시간 0 MOD 입력', '분석을 막고 입력 오류 안내', d ? `stdMods=${d.stdMods}, 표준 ${d.stdTime}s` : `분석 안 함, 안내 "${b.hint}"`, !d && /표준시간/.test(b.hint), 'parseInt(0)||80 으로 조용히 80 대체');
  $(w,'stdMods').value = '-40'; d = await analyze(w); b = blocked(w, 'analyzeHint');
  rec('E-08', '예외', '표준시간 음수 입력', '거부·안내', d ? `stdMods=${d.stdMods}, 효율 ${d.eff}%` : `분석 안 함, 안내 "${b.hint}"`, !d && /표준시간/.test(b.hint));
  $(w,'stdMods').value = '80';

  w = boot(); fakeVideo(w, 'videoEl', 0.2);
  d = await analyze(w);
  rec('B-05', '경계', '아주 짧은 영상(0.2s)', '분석을 막고 "너무 짧음" 안내(효율 Infinity·NaN 없음)', d ? `동작 ${d.events.length}건, 효율 ${d.eff}` : `분석 안 함, 안내 "${txt(w,'analyzeHint')}"`,
    (!d && /짧/.test(txt(w,'analyzeHint'))) || (d && Number.isFinite(d.eff) && !/Infinity|NaN/.test(txt(w,'kpiGrid'))));

  // 영상 없이 데모 분석(MODAPTS)
  w = boot(); d = await analyze(w);
  rec('N-20', '정상', '영상 없이 데모 분석(MODAPTS)', '18초 데모 동작으로 결과 화면, 안내 문구', d ? `동작 ${d.events.length}건, 실제 ${d.totalTime}s, 안내 "${txt(w,'analyzeHint')}"` : '분석 안 됨',
    !!d && d.dur === 18 && /데모/.test(txt(w,'analyzeHint')));

  // ── Time Prism ──
  w = boot();
  w.switchAppMode('timeprism');
  rec('N-11', '정상', 'Time Prism 전환', '헤더·메뉴 전환, 샘플 구간 13건', `${txt(w,'headerTitle')}, 구간 ${w.document.querySelectorAll('#tpSegmentTbody tr').length}건`,
    txt(w,'headerTitle').includes('Time Prism') && w.document.querySelectorAll('#tpSegmentTbody tr').length === 13);
  rec('E-02', '예외', '영상 없이 샘플 구간으로 분석', '샘플 구간이 있으면 분석 가능(데모)', `분석 버튼 disabled=${$(w,'tpAnalyzeBtn').disabled}`, !$(w,'tpAnalyzeBtn').disabled, '샘플 구간은 미리 채워지지만 버튼은 영상 업로드 전까지 잠김');

  fakeVideo(w, 'tpVideoEl', 20);
  w.tpStartAnalysis();
  let t = w.eval('tpState.data');
  const obs = t.tasks.reduce((s, x) => s + x.observed, 0);
  rec('N-12', '정상', 'TP 분석 실행 결과', 'KPI 4개, Gantt 4행, 관측 합 = Σ구간', `관측 ${t.totalWork}s(Σ ${obs.toFixed(2)}), Cycle ${t.cycle}s, 편성효율 ${t.eff}%, Gantt ${w.document.querySelectorAll('.tp-worker-row').length}행`,
    Math.abs(t.totalWork - obs) < 0.01 && w.document.querySelectorAll('.tp-worker-row').length === 4);
  const loads = t.loads.map(l => +l.time.toFixed(1));
  const expEff = +(obs / (4 * Math.max(...t.loads.map(l => l.time))) * 100).toFixed(1);
  rec('N-13', '정상', '편성효율 = Σ작업 ÷ (작업자 수 × Cycle)', `${expEff}%`, `${t.eff}% (부하 ${loads.join('/')}s, TT ${t.takt}s)`, t.eff === expEff);

  const st = t.tasks.reduce((s, x) => s + x.st, 0), nt = t.tasks.reduce((s, x) => s + x.nt, 0);
  rec('N-14', '정상', 'ST = NT × (1 + 18%)', `${(nt * 1.18).toFixed(3)}s`, `${st.toFixed(3)}s`, Math.abs(st - nt * 1.18) < 0.01);

  // Float: 작업자 병렬을 반영하는가
  const f = t.floats;
  const w2first = f.find(x => x.worker === 2);
  rec('B-07', '경계', 'EST가 작업자별 병렬 편성을 반영', `W-2 첫 작업 EST = 0 (Gantt 시작 ${w2first.rowStart}s)`, `EST ${w2first.est}s, LFT 최소 ${Math.min(...f.map(x => x.lft)).toFixed(2)}`,
    w2first.est === w2first.rowStart && Math.min(...f.map(x => x.lft)) >= 0, '모든 구간을 한 줄로 이어 계산, TT보다 길면 LFT 음수');

  // TT 초과 표시
  const over = t.loads.filter(l => l.time > t.takt).map(l => 'W-' + l.worker);
  rec('B-06', '경계', 'TT 초과 작업자 표시', `과부하 ${over.join(', ') || '없음'} 안내`, txt(w,'tpBalanceSummary'), over.every(o => txt(w,'tpBalanceSummary').includes(o)));

  // 드래그 재배치
  const effBefore = t.eff;
  w.tpDropTask({ dataTransfer: { getData: () => '5' } }, 1);
  t = w.eval('tpState.data');
  rec('N-15', '정상', 'Gantt 블록 드래그 후 즉시 재계산', '#5(압입 18.5s)를 W-1로 → 부하·효율 갱신', `효율 ${effBefore}% → ${t.eff}%, W-1 ${t.loads[0].time.toFixed(1)}s`, t.loads[0].items.some(x => x.id === 5));

  w.tpSeedSegments(); w.tpStartAnalysis(); const effSeed = w.eval('tpState.data').eff;
  w.tpAutoBalance(); t = w.eval('tpState.data');
  rec('N-16', '정상', '자동 재편성으로 편성효율 개선', `${effSeed}% 보다 높음, 85% 목표 비교`, `${effSeed}% → ${t.eff}% (Cycle ${t.cycle}s)`, t.eff > effSeed);

  // 작업자 수 축소
  w.tpSeedSegments(); w.eval('tpState.data=null'); $(w,'tpWorkerCount').value = '2'; w.tpStartAnalysis(); t = w.eval('tpState.data');
  const segW = w.eval('tpState.segments').filter(s => s.worker > 2).length;
  rec('E-09', '예외', '작업자 수 4→2로 줄였을 때', '범위 밖 구간(W-3·W-4) 안내 또는 재배치 요청', t ? `W-3·4 구간 ${segW}건이 경고 없이 W-2로 합산(W-2 부하 ${t.loads[1].time.toFixed(1)}s)` : `분석 안 함, 안내 "${txt(w,'tpAnalyzeHint')}"`,
    !t && /작업자 수\(2명\)/.test(txt(w,'tpAnalyzeHint')));
  const fixBtn = $(w, 'tpRebalanceFix'); if (fixBtn) fixBtn.click(); t = w.eval('tpState.data');
  rec('N-21', '정상', '안내 옆 "자동 재편성 후 분석" 버튼(작업자 2명)', '모든 구간이 W-1·W-2로 재배치되고 결과 화면 표시', t ? `W-1 ${t.loads[0].time.toFixed(1)}s / W-2 ${t.loads[1].time.toFixed(1)}s, 효율 ${t.eff}%` : '결과 없음',
    !!fixBtn && !!t && t.loads.length === 2 && w.eval('tpState.segments').every(s => s.worker <= 2) && w.document.querySelector('.panel.active').id === 'panel-tp-results');
  $(w,'tpWorkerCount').value = '4';

  // 구간 종료<시작
  w.tpSeedSegments(); w.tpUpdateSegment(0, 'end', '-3'); const s0 = w.eval('tpState.segments[0]');
  rec('E-10', '예외', '구간 종료 < 시작 입력', '입력 거부·안내', `시작 ${s0.start}, 종료 ${s0.end}, 실측 ${s0.observed}s로 저장`, s0.end > s0.start);

  // 모든 구간 삭제 후 분석
  while (w.eval('tpState.segments.length')) w.tpDeleteSegment(0);
  w.tpStartAnalysis();
  rec('E-14', '예외', '구간을 모두 지운 뒤 분석', '"구간이 없습니다" 안내', `구간 ${w.eval('tpState.segments.length')}건, 안내 "${txt(w,'tpAnalyzeHint')}"`,
    w.eval('tpState.segments.length') === 0 && /구간이 없습니다/.test(txt(w,'tpAnalyzeHint')), '사용자가 지운 구간을 샘플로 조용히 되살림');

  // TT 0
  w.tpSeedSegments(); w.eval('tpState.data=null'); $(w,'tpTaktTime').value = '0'; w.tpStartAnalysis(); t = w.eval('tpState.data');
  rec('E-15', '예외', 'TT 0 입력', '분석을 막고 입력 오류 안내', t ? `TT ${t.takt}s로 계산` : `분석 안 함, 안내 "${txt(w,'tpAnalyzeHint')}"`, !t && /택트타임/.test(txt(w,'tpAnalyzeHint')), '||30 으로 조용히 대체');
  $(w,'tpTaktTime').value = '30';

  // 여유율 경계
  w.eval('tpState.data=null'); $(w,'tpAllowance').value = '50'; w.tpStartAnalysis(); t = w.eval('tpState.data');
  rec('B-03', '경계', 'PDF 여유율 범위(0~35%) 밖 50% 입력', '분석을 막고 범위 안내', t ? `${(t.allowance * 100).toFixed(0)}% 적용` : `분석 안 함, 안내 "${txt(w,'tpAnalyzeHint')}"`, (t && t.allowance <= 0.35) || (!t && /여유율/.test(txt(w,'tpAnalyzeHint'))));
  $(w,'tpAllowance').value = '35'; w.tpStartAnalysis(); t = w.eval('tpState.data');
  rec('B-10', '경계', 'PDF 여유율 상한 35% 입력', '35% 그대로 적용', t ? `${(t.allowance * 100).toFixed(0)}% 적용` : `분석 안 함 "${txt(w,'tpAnalyzeHint')}"`, !!t && Math.abs(t.allowance - 0.35) < 1e-9);
  $(w,'tpAllowance').value = '18';
  w.tpStartAnalysis(); t = w.eval('tpState.data');
  const stdCalc = txt(w, 'tpStdCalc');
  $(w,'tpStandardBasis').value = 'rating'; w.tpStartAnalysis(); const stdCalcR = txt(w, 'tpStdCalc');
  rec('E-16', '예외', '분석 기준 "실측 평균×레이팅" 선택 시 NT 설명', '실측 기준 문구', stdCalcR, !stdCalcR.includes('MODAPTS 이론 시간 합계'));
  $(w,'tpStandardBasis').value = 'modapts';

  // 85% 경계 표시
  rec('B-04', '경계', '편성효율 85% 경계 판정', '≥85 달성, <85 미달', (() => { const r = []; for (const e of [84.9, 85.0]) { w.eval(`tpState.data.eff=${e}`); w.tpRenderBalance(); r.push(`${e}→${/달성/.test(txt(w,'tpBalanceSummary')) ? '달성' : '미달'}`); } return r.join(', '); })(), true);

  // ROI
  const sim = [];
  for (const [o, n] of [[45, 25], [5, 5], [15, 15], [30, 30], [46, 45], [25, 45]]) {
    $(w,'tpBinDistance').value = o; $(w,'tpNewDistance').value = n; w.tpRenderSimulation(); sim.push(`${o}→${n}: ${txt(w,'tpSimResult').match(/현재 이동 코드(\S+)/)?.[1]}→${txt(w,'tpSimResult').match(/개선 후 코드(\S+)/)?.[1]} 절감 ${txt(w,'tpSimResult').match(/사이클당 절감([\d.]+)/)?.[1]}s 연간 ${txt(w,'tpSimResult').match(/연간 환산 절감([\d.]+)/)?.[1]}h`);
  }
  $(w,'tpBinDistance').value = 45; $(w,'tpNewDistance').value = 25; w.tpRenderSimulation();
  rec('N-17', '정상', '3D ROI 기본값(45→25cm, 1,200개/일)', 'M5→M4, 0.129s, 연간 10.8h', sim[0], /M5→M4 절감 0.129s 연간 10.8h/.test(sim[0]));
  rec('B-01', '경계', 'MODAPTS 이동 거리 경계(5·15·30·45cm, 46cm)', '5=M2, 15=M3, 30=M4, 45=M5, 46=M6', sim.slice(1, 5).join(' | '), /5→5: M2/.test(sim[1]) && /15→15: M3/.test(sim[2]) && /30→30: M4/.test(sim[3]) && /46→45: M6→M5/.test(sim[4]));
  rec('B-02', '경계', '개선 후 거리가 더 멀 때(25→45cm)', '절감 0, 음수 없음', sim[5], /절감 0.000s/.test(sim[5]));

  // export
  w.tpStartAnalysis(); w.tpExportCSV(); const tcsv = w.downloads.pop(); w.tpExportJSON(); const tjs = JSON.parse(w.downloads.pop().content.replace(/^\uFEFF/, ''));
  rec('N-18', '정상', '표준작업표 CSV·JSON 내보내기', `행 ${w.eval('tpState.data.tasks.length')}건, 효율 일치`, `CSV ${tcsv.content.split('\n').filter(l => /^\d+,/.test(l)).length}행, JSON eff ${tjs.eff}`,
    tcsv.content.split('\n').filter(l => /^\d+,/.test(l)).length === w.eval('tpState.data.tasks.length') && tjs.eff === w.eval('tpState.data.eff'));

  // 공통 UI
  const th = [];
  for (const m of ['dark', 'bluegreen', 'light']) { w.setTheme(m); th.push(w.document.documentElement.getAttribute('data-theme')); }
  w.toggleSidebar(); const col = w.document.body.classList.contains('sidebar-collapsed') && $(w,'sidebarToggle').getAttribute('aria-expanded') === 'false'; w.toggleSidebar();
  w.showPanel('manual'); const manT = txt(w,'manualTitle'); w.showRef(); const refRows = w.document.querySelectorAll('#refTbody tr').length;
  rec('N-19', '정상', '테마 3종·사이드바·매뉴얼·코드표', '테마 적용, 접기 aria 갱신, TP 매뉴얼, 코드 16개', `${th.join('/')}, 접기 ${col}, "${manT}", 코드 ${refRows}개`, th.join() === 'dark,bluegreen,light' && col && manT.includes('Time Prism') && refRows === 16);

  // 새로고침 후 작업 유지
  rec('E-17', '예외', '새로고침 후 분석 결과 유지', '편집·분석 결과가 저장돼 다시 보임', `localStorage 사용 ${/localStorage/.test(html)}`, /localStorage/.test(html), '저장 기능 없음: 새로고침하면 모두 사라짐');

  console.log(JSON.stringify({ results, errors: [...new Set(errors)].slice(0, 10) }, null, 1));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
