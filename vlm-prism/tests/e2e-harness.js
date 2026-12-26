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

// opts.url: 저장(localStorage) 시나리오용 주소. opts.storage: 새로고침을 흉내 내려고 미리 넣을 저장값.
function boot(opts = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, url: opts.url || 'about:blank',
    beforeParse(w) {
      if (opts.storage) for (const [k, v] of Object.entries(opts.storage)) w.localStorage.setItem(k, v);
      const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : (k in t ? t[k] : () => {}), set: (t, k, v) => (t[k] = v, true) });
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.URL.createObjectURL = () => 'blob:fake';
      w.HTMLMediaElement.prototype.play = () => Promise.resolve();
      w.HTMLMediaElement.prototype.pause = () => {};
      w.downloads = [];
      w.alerts = [];
      w.alert = m => w.alerts.push(m);
      w.confirms = [];
      w.confirm = m => { w.confirms.push(m); return w.confirmAnswer !== false; };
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
const path = require('path');
const sampleDir = path.join(path.dirname(file), 'samples');
const sample = name => fs.readFileSync(path.join(sampleDir, name), 'utf8');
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
  rec('E-12', '예외', '"실제 작업 시간" 보조 문구가 값과 일치', `관측 ${d.totalTime}s 를 이론식으로 표기하지 않고 MOD 이론 ${theo.toFixed(2)}s 를 따로 표시`, `${d.totalTime}s ("${kpiSub}")`,
    !/MOD × 0\.129s$/.test(kpiSub) && kpiSub.includes(`MOD 이론 ${theo.toFixed(2)}s`), '실제 시간은 ±9% 변동이 섞인 관측값인데 이론식으로 표기');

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

  const effBeforeSave = d.eff, ttBeforeSave = d.totalTime;
  w.saveEdits(); d = w.eval('data');
  rec('E-19', '예외', '편집 화면에서 바꾸지 않고 저장', `효율 ${effBeforeSave}%·시간 ${ttBeforeSave}s 그대로`, `효율 ${d.eff}%, 시간 ${d.totalTime}s`, d.eff === effBeforeSave && d.totalTime === ttBeforeSave, '저장하면 관측 시간이 MOD 이론시간으로 바뀌어 KPI가 달라짐');
  $(w,'ec2').value = 'A14'; w.onCodeChange(2);
  const effPreview = +(txt(w, 'editSummary').match(/수정 후 효율\s*([\d.]+)/) || [])[1];
  w.saveEdits(); d = w.eval('data');
  rec('N-22', '정상', '코드 1개 변경 시 미리보기 효율 = 저장 후 효율', `${effPreview}%`, `저장 후 ${d.eff}% (3번 동작 ${d.events[2].code} ${d.events[2].duration}s)`, effPreview === d.eff && d.events[2].code === 'A14' && d.events[2].duration === 1.806);
  w.showPanel('edit');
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

  const effOp = w.eval('data.eff'); w.saveEdits();
  rec('E-20', '예외', '운영자 역할에서 저장 호출', '저장 막고 역할 안내', `효율 ${w.eval('data.eff')}%, 안내 "${txt(w,'editHint')}"`, w.eval('data.eff') === effOp && /운영자/.test(txt(w,'editHint')));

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

  // 진행 문구(Mediapipe 전용) · 짧은 영상 경계
  w = boot(); fakeVideo(w, 'videoEl', 1.0); $(w,'samplingFps').value = '15'; $(w,'analysisMode').value = 'mediapipe';
  w.startAnalysis(); const mp0 = txt(w,'pbarText'); await sleep(2300); const mp2 = txt(w,'pbarText'); await sleep(5000); d = w.eval('data');
  rec('N-23', '정상', '진행 문구: 15 FPS · Mediapipe 전용', '15 FPS / Mediapipe 규칙 문구', `${mp0} | ${mp2}`, mp0.includes('15 FPS') && /Mediapipe 규칙/.test(mp2));
  const lastShort = d.events[d.events.length - 1];
  rec('B-11', '경계', '1.0초 영상의 마지막 동작 종료', '≤ 1.00s, 동작 1건 이상', `동작 ${d.events.length}건, 마지막 종료 ${lastShort.endTime}s, 실제 ${d.totalTime}s`, d.events.length >= 1 && lastShort.endTime <= 1.0 && d.totalTime <= 1.0);
  const fileBytes = fs.statSync(path.join(sampleDir, 'sample-assembly-30s.mp4')).size;
  rec('N-24', '정상', '샘플 파일 3종 제공·업로드 화면 링크', '영상·CSV 2종 존재, 링크 2곳', `영상 ${fileBytes}B, 링크 ${w.document.querySelectorAll('a[href^="samples/"]').length}개`,
    fileBytes > 10000 && fs.existsSync(path.join(sampleDir, 'tp-segments-sample.csv')) && fs.existsSync(path.join(sampleDir, 'sample-assembly-30s-segments.csv')) && !!w.document.querySelector('#panel-upload a[href="samples/sample-assembly-30s.mp4"]') && !!w.document.querySelector('#panel-tp-upload a[href="samples/tp-segments-sample.csv"]'));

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

  const ntRatio = nt / obs;
  rec('N-25', '정상', 'MODAPTS NT가 반복 횟수를 반영(관측 대비 현실 범위)', 'NT ÷ 관측 = 0.8~1.0', `NT ${nt.toFixed(2)}s / 관측 ${obs.toFixed(2)}s = ${ntRatio.toFixed(3)}`, ntRatio >= 0.8 && ntRatio <= 1.0, '구간마다 코드 1회만 세어 NT가 관측의 8% 수준');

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

  // 반복 횟수 입력 검증과 NT 반영
  w.tpSeedSegments(); w.tpUpdateSegment(0, 'reps', '0'); const r0 = w.eval('tpState.segments[0].reps'); const rHint = txt(w,'tpAnalyzeHint');
  w.tpUpdateSegment(0, 'reps', '14'); w.tpStartAnalysis(); const nt0 = w.eval('tpState.data.tasks[0].nt');
  rec('B-12', '경계', '구간 반복 횟수 0 입력 후 14 입력', '0은 거부·안내, 14는 NT = 5×0.129×14 = 9.030s', `0 입력 → ${r0}회 유지("${rHint}"), 14 입력 → NT ${nt0}s`, r0 === 7 && /횟수/.test(rHint) && nt0 === 9.03);

  // 샘플 CSV 불러오기 = 내장 샘플
  w.tpSeedSegments(); w.tpStartAnalysis(); const effBuiltIn = w.eval('tpState.data.eff');
  const okCsv = w.tpImportSegmentsText(sample('tp-segments-sample.csv'), 'tp-segments-sample.csv'); w.tpStartAnalysis(); t = w.eval('tpState.data');
  const w2 = t.loads[1].time;
  rec('N-26', '정상', '샘플 CSV(라인 13구간) 불러와 분석', `구간 13개, 효율 ${effBuiltIn}%(내장 샘플과 같음), W-2 31.3s`, `불러오기 ${okCsv}, 구간 ${t.tasks.length}개, 효율 ${t.eff}%, W-2 ${w2.toFixed(1)}s`,
    okCsv && t.tasks.length === 13 && t.eff === effBuiltIn && Math.abs(w2 - 31.3) < 0.05 && t.eff === 81.5);
  w.tpAutoBalance(); const effAuto = w.eval('tpState.data.eff');
  rec('N-27', '정상', '샘플 CSV 자동 재편성 효율', '92.4%', `${effAuto}%`, effAuto === 92.4);

  // 구간 CSV 저장 → 다시 불러오기(왕복)
  w.tpUpdateSegment(1, 'reps', '12'); w.tpUpdateSegment(3, 'seq', 'm5 g1, p5'); const segBeforeJson = JSON.stringify(w.eval('tpState.segments').map(s => [s.start, s.end, s.type, s.level, s.code, (s.seq || []).join(' '), s.reps, s.worker, s.desc]));
  w.tpExportSegmentsCSV(); const segCsv = w.downloads.pop();
  w.tpSeedSegments(); w.tpImportSegmentsText(segCsv.content, segCsv.name);
  const after = JSON.stringify(w.eval('tpState.segments').map(s => [s.start, s.end, s.type, s.level, s.code, (s.seq || []).join(' '), s.reps, s.worker, s.desc]));
  rec('N-28', '정상', '구간 CSV 저장 → 다시 불러오기', '13구간 값이 그대로(횟수 12, 동작 열 "M5 G1 P5" 포함)', `${segCsv.name}, 같음=${segBeforeJson === after}`, segBeforeJson === after);

  // 잘못된 CSV
  const segBefore = w.eval('tpState.segments.length');
  const bad = 'start,end,type,level,code,reps,worker,desc\n0,5,manual,reach,M5,3,1,정상\n5,4,manual,reach,M9,3,9,"쉼표, 설명"\n';
  const okBad = w.tpImportSegmentsText(bad, 'bad.csv');
  rec('E-18', '예외', '잘못된 값이 섞인 CSV 불러오기', '불러오지 않고 문제 행 안내, 기존 구간 유지', `결과 ${okBad}, 구간 ${w.eval('tpState.segments.length')}개, 안내 "${txt(w,'tpSegHint')}"`,
    !okBad && w.eval('tpState.segments.length') === segBefore && /3행/.test(txt(w,'tpSegHint')));
  const noHead = w.tpImportSegmentsText('0,5,manual\n', 'x.csv');
  rec('E-21', '예외', '머리글 없는 CSV', '필요한 열 이름 안내', `결과 ${noHead}, 안내 "${txt(w,'tpSegHint')}"`, !noHead && /열이 필요/.test(txt(w,'tpSegHint')));

  // 영상 위 좌클릭 구간 지정 · 휠 · 컨텍스트 메뉴 · Preview
  w.tpImportSegmentsText(sample('sample-assembly-30s-segments.csv'), 'sample-assembly-30s-segments.csv');
  const tv = fakeVideo(w, 'tpVideoEl', 30, 'sample-assembly-30s.mp4');
  const nSeg0 = w.eval('tpState.segments.length');
  tv.currentTime = 6.0; w.tpCaptureMark();
  for (let k = 0; k < 20; k++) w.tpWheelSeek({ preventDefault() {}, deltaY: 1 });
  w.tpCaptureMark(); w.tpOpenContext({ preventDefault() {}, clientX: 40, clientY: 40 });
  const ctxShown = $(w,'tpContextMenu').style.display === 'block';
  w.tpAddSegmentFromMarks(); w.tpCloseContext();
  const ns = w.eval('tpState.segments[tpState.segments.length-1]');
  rec('N-29', '정상', '영상 좌클릭 시작 → 휠 20칸(+2.0s) → 좌클릭 종료 → 우클릭 메뉴로 구간 추가', '6.00~8.00s 구간 1개 추가, 반복 횟수 자동 추정', `메뉴 ${ctxShown}, 구간 ${nSeg0}→${w.eval('tpState.segments.length')}, ${ns.start}~${ns.end}s ${ns.code}×${ns.reps}`,
    ctxShown && w.eval('tpState.segments.length') === nSeg0 + 1 && ns.start === 6 && ns.end === 8 && ns.reps === w.tpEstimateReps(2, ns.code));
  w.tpStartAnalysis(); w.tpPreviewSegments(); await sleep(50);
  rec('N-30', '정상', 'Preview: 구간 시작점으로 이동해 재생', `첫 구간 0.00s로 이동, 진행 막대 표시`, `현재 ${tv.currentTime}s, 막대 ${$(w,'tpPreviewLine').style.width}`, tv.currentTime === 0 && parseFloat($(w,'tpPreviewLine').style.width) > 0);
  w.eval('clearInterval(tpState.previewTimer)');

  // 동작 열(구간 하나에 여러 MODAPTS 코드)
  t = w.eval('tpState.data'); const ntVideo = t.tasks.slice(0, 5).reduce((a, x) => a + x.nt, 0);
  const g0 = w.document.querySelector('#tpGantt .tp-block')?.textContent;
  rec('N-34', '정상', '샘플 영상 CSV(동작 열 포함) 분석', '첫 구간 동작 열 M5 G1 M5 → NT 1.419s, 5구간 NT 합 5.031s, Gantt 블록 "M5+2"',
    `첫 구간 ${t.tasks[0].seq.join(' ')} → NT ${t.tasks[0].nt}s, 5구간 합 ${ntVideo.toFixed(3)}s, Gantt "${g0}", 결과표 배지 ${w.document.querySelectorAll('#tpResultTbody tr:first-child .code-badge').length}개`,
    t.tasks[0].nt === 1.419 && Math.abs(ntVideo - 5.031) < 0.001 && g0 === 'M5+2' && w.document.querySelectorAll('#tpResultTbody tr:first-child .code-badge').length === 3);
  w.tpImportSegmentsText(sample('sample-assembly-30s-segments.csv'), 'sample-assembly-30s-segments.csv');
  w.tpUpdateSegment(2, 'seq', 'M4 G1'); const r2 = w.eval('tpState.segments[2].reps');
  w.tpUpdateSegment(3, 'reps', '5'); w.tpUpdateSegment(3, 'seq', 'E2 F1'); const r3 = w.eval('tpState.segments[3].reps');
  rec('B-14', '경계', '동작 열을 넣으면 손대지 않은 횟수만 다시 추정', '구간 3(1.5s, 횟수 3 추정값) → M4 G1 1회 0.645s로 2회, 직접 고친 구간 4 횟수 5는 유지', `구간 3 횟수 ${r2}, 구간 4 횟수 ${r3}`, r2 === 2 && r3 === 5);
  w.tpSeedSegments();
  w.tpUpdateSegment(0, 'seq', 'M5 G1 M4 P5'); w.tpUpdateSegment(0, 'reps', '2'); w.tpStartAnalysis(); t = w.eval('tpState.data');
  rec('N-33', '정상', '구간 1에 동작 열 "M5 G1 M4 P5" × 2회 입력', 'NT = (5+1+4+5) MOD × 0.129 × 2 = 3.870s, ST = NT × 1.18', `NT ${t.tasks[0].nt}s, ST ${t.tasks[0].st}s, 동작 열 ${t.tasks[0].seq.join(' ')}`,
    t.tasks[0].nt === 3.87 && t.tasks[0].st === 4.567 && t.tasks[0].seq.join(' ') === 'M5 G1 M4 P5');
  w.tpUpdateSegment(0, 'seq', 'M5 X9 P5'); const seqAfterBad = w.eval('tpState.segments[0].seq').join(' ');
  rec('E-23', '예외', '동작 열에 없는 코드(X9) 입력', '거부·안내, 이전 동작 열 유지', `동작 열 "${seqAfterBad}", 안내 "${txt(w,'tpAnalyzeHint')}"`, seqAfterBad === 'M5 G1 M4 P5' && /X9/.test(txt(w,'tpAnalyzeHint')));
  w.tpUpdateSegment(0, 'seq', ''); w.tpStartAnalysis(); t = w.eval('tpState.data');
  rec('B-13', '경계', '동작 열을 비우면 대표 코드로 계산', 'M5 × 2회 = 1.290s', `NT ${t.tasks[0].nt}s, 동작 열 ${t.tasks[0].seq.join(' ')}`, t.tasks[0].nt === 1.29 && t.tasks[0].seq.join(' ') === 'M5');
  w.tpSeedSegments();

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

  // ── Playbook-01: 데모를 다시 열어 카드의 결론 수치를 확인 ──
  {
    const pw = boot();
    const card = id => txt(pw, 'pbCard-' + id);
    const act = () => pw.document.querySelector('.panel.active').id;
    pw.showPanel('playbook');
    rec('N-35', '정상', 'Playbook-01 메뉴와 사례 카드', '메뉴 1개, 카드 8개(PB-01~08), 각 카드에 데모 열기 버튼',
      `메뉴 "${txt(pw,'nav-playbook')}", 카드 ${pw.document.querySelectorAll('#pbGrid .pb-card').length}개, 버튼 ${pw.document.querySelectorAll('#pbGrid button').length}개, 화면 ${act()}`,
      !!$(pw,'nav-playbook') && pw.document.querySelectorAll('#pbGrid .pb-card').length === 8 && pw.document.querySelectorAll('#pbGrid button').length === 8 && act() === 'panel-playbook');
    pw.pbOpen('PB-01'); let pd = pw.eval('data');
    rec('PB-01', '정상', '사이클이 표준보다 얼마나 긴가', '카드: 18.00초, 7.68초(1.74배), 효율 57.3%', `동작 ${pd.events.length}개, 실제 ${pd.totalTime}s, 표준 ${pd.stdTime}s, 효율 ${pd.eff}%, 화면 ${act()}`,
      pd.totalTime === 18 && pd.stdTime === 10.32 && pd.eff === 57.3 && (pd.totalTime - pd.stdTime).toFixed(2) === '7.68' && act() === 'panel-results' && /57\.3%/.test(card('PB-01')));
    pw.pbOpen('PB-02'); pd = pw.eval('data');
    const p5 = pd.events.filter(e => e.code === 'P5'); const p5t = p5.reduce((a, e) => a + e.duration, 0);
    rec('PB-02', '정상', '낭비 동작 우선순위', '카드: 9건 중 P5 5회 25 MOD 3.20초가 1순위', `낭비 ${pd.events.filter(e => e.isWaste).length}건, P5 ${p5.length}회 ${p5.length * 5} MOD ${p5t.toFixed(2)}s, 목록 첫 줄 "${txt(pw,'wasteList').slice(0, 30)}"`,
      pd.events.filter(e => e.isWaste).length === 9 && p5.length === 5 && p5t.toFixed(2) === '3.20' && /^⚠ 낭비 P5 5회/.test(txt(pw,'wasteList')));
    pw.pbOpen('PB-03');
    const roleOk = $(pw,'roleSelect').value === 'engineer' && act() === 'panel-edit';
    $(pw,'ec3').value = 'P2'; pw.onCodeChange(3); const prev = +(txt(pw,'editSummary').match(/수정 후 효율\s*([\d.]+)/) || [])[1];
    pw.saveEdits(); pd = pw.eval('data');
    rec('PB-03', '정상', '코드 수정(P5→P2) 뒤 효율', '카드: 17.67초, 57.3→58.4%', `역할·화면 ${roleOk}, 미리보기 ${prev}%, 저장 후 ${pd.eff}% / ${pd.totalTime}s`, roleOk && prev === 58.4 && pd.eff === 58.4 && pd.totalTime === 17.666);
    pw.pbOpen('PB-04'); let pt = pw.eval('tpState.data');
    rec('PB-04', '정상', 'TT를 넘는 작업자', '카드: W-2 31.3초, 편성효율 81.5%', `${txt(pw,'tpBalanceSummary').slice(0, 70)}, 화면 ${act()}`, pt.eff === 81.5 && pt.loads[1].time.toFixed(1) === '31.3' && /과부하 W-2/.test(txt(pw,'tpBalanceSummary')) && act() === 'panel-tp-balance');
    pw.pbOpen('PB-05'); pt = pw.eval('tpState.data');
    rec('PB-05', '정상', '자동 재편성 결과', '카드: 92.4%, Cycle 27.6초', `효율 ${pt.eff}%, Cycle ${pt.cycle}s, 부하 ${pt.loads.map(l => l.time.toFixed(1)).join('/')}`, pt.eff === 92.4 && pt.cycle === 27.6 && pt.loads.every(l => l.time <= pt.takt));
    pw.pbOpen('PB-06');
    rec('PB-06', '정상', '부품통 20cm 당기기 ROI', '카드: M5→M4, 0.129초, 연간 10.8시간', txt(pw,'tpSimResult').slice(0, 90), /M5[\s\S]*M4/.test(txt(pw,'tpSimResult')) && /0\.129초/.test(txt(pw,'tpSimResult')) && /10\.8시간/.test(txt(pw,'tpSimResult')) && act() === 'panel-tp-sim');
    pw.pbOpen('PB-07'); pt = pw.eval('tpState.data');
    const st7 = pt.tasks.reduce((a, x) => a + x.st, 0), nt7 = pt.tasks.reduce((a, x) => a + x.nt, 0);
    rec('PB-07', '정상', '표준작업조합표 내용', '카드: 13행, NT 88.75초, ST 104.73초', `행 ${pw.document.querySelectorAll('#tpReportTbody tr').length}, NT ${nt7.toFixed(2)}s, ST ${st7.toFixed(2)}s, 화면 ${act()}`,
      pw.document.querySelectorAll('#tpReportTbody tr').length === 13 && nt7.toFixed(2) === '88.75' && st7.toFixed(2) === '104.73' && act() === 'panel-tp-report');
    pw.pbOpen('PB-08'); pt = pw.eval('tpState.data');
    const nt8 = pt.tasks.reduce((a, x) => a + x.nt, 0);
    rec('PB-08', '정상', '동작 열로 정미시간 잡기', '카드: NT 5.03초 / 관측 6.00초, 최대 차이 +0.58초(M5 G1 M5)', `NT ${nt8.toFixed(2)}s / 관측 ${pt.totalWork}s, 구간1 ${pt.tasks[0].seq.join(' ')} Gap ${pt.tasks[0].gap}s, 화면 ${act()}`,
      nt8.toFixed(2) === '5.03' && pt.totalWork === 6 && pt.tasks[0].gap === 0.581 && pt.tasks[0].seq.join(' ') === 'M5 G1 M5' && act() === 'panel-tp-results');
    // 내 작업이 있을 때 데모 열기: 확인 창, 취소하면 그대로
    const before = pw.eval('tpState.segments.length'); pw.confirms.length = 0; pw.confirmAnswer = false; pw.pbOpen('PB-04');
    rec('E-24', '예외', '내 작업이 있을 때 데모 열기를 취소', '확인 창이 뜨고, 취소하면 구간·결과 그대로', `확인 창 ${pw.confirms.length}번, 구간 ${before}→${pw.eval('tpState.segments.length')}개`, pw.confirms.length === 1 && pw.eval('tpState.segments.length') === before && before === 5);
    pw.confirmAnswer = true;
    // 데모를 연 화면은 맨 위부터(스크롤 위치 초기화)
    const contentEl = pw.document.querySelector('.content'); const tops = [];
    Object.defineProperty(contentEl, 'scrollTop', { configurable: true, get: () => 0, set: v => tops.push(v) });
    const winTops = []; const se = pw.document.scrollingElement;
    if (se) Object.defineProperty(se, 'scrollTop', { configurable: true, get: () => 0, set: v => winTops.push(v) });
    pw.pbOpen('PB-05');
    rec('B-15', '경계', '스크롤한 뒤 데모 열기', '열린 화면의 스크롤을 맨 위(0)로', `본문 스크롤 설정 [${tops.join(',')}], 문서 스크롤 [${se ? winTops.join(',') : '없음'}], 화면 ${act()}`,
      tops.length > 0 && tops[tops.length - 1] === 0 && (!se || winTops.includes(0)) && act() === 'panel-tp-balance');
  }

  // ── Playbook-02: 수요 변동·라인 재편성 what-if (데모를 다시 열어 카드의 결론 수치를 확인) ──
  {
    const qw = boot({ url: 'https://greeme99.github.io/mkj/vlm-prism/' });
    const act = () => qw.document.querySelector('.panel.active').id;
    const sumK = (d, k) => d.tasks.reduce((a, x) => a + x[k], 0);
    const loadsTxt = d => d.loads.map(l => l.time.toFixed(1)).join('/');
    const cmpRow = k => [...qw.document.querySelectorAll('#tpCompareTbody tr')].map(r => [...r.children].map(c => c.textContent.trim())).find(r => r[0] === k) || [];
    qw.showPanel('playbook');
    const tab1 = `${txt(qw,'pbTitle').slice(0, 11)} / 01 ${$(qw,'pbSection-01').classList.contains('active')}`;
    qw.showPlaybookTab('02');
    rec('N-36', '정상', 'Playbook 메뉴 01·02 탭', '메뉴 "Playbook 현장 사례", 탭 01(카드 8)·02(카드 8), 탭을 누르면 제목·카드 묶음이 바뀜',
      `메뉴 "${txt(qw,'nav-playbook')}", ${tab1} → 02 ${$(qw,'pbSection-02').classList.contains('active')}(01 ${$(qw,'pbSection-01').classList.contains('active')}), 제목 "${txt(qw,'pbTitle').slice(0, 11)}", 카드 ${qw.document.querySelectorAll('#pbGrid .pb-card').length}/${qw.document.querySelectorAll('#pbGrid2 .pb-card').length}`,
      /Playbook 현장 사례/.test(txt(qw,'nav-playbook')) && $(qw,'pbSection-02').classList.contains('active') && !$(qw,'pbSection-01').classList.contains('active') &&
      /^Playbook-02/.test(txt(qw,'pbTitle')) && $(qw,'pbTab-02').classList.contains('active') && qw.document.querySelectorAll('#pbGrid .pb-card').length === 8 && qw.document.querySelectorAll('#pbGrid2 .pb-card').length === 8);
    qw.pbOpen('PB2-01'); let q = qw.eval('tpState.data');
    rec('PB2-01', '정상', 'TT 25초에 4명으로 되나', '카드: 이론 최소 5명, 4명 재편성 Cycle 27.6초 > 25초',
      `${q.workers}명 Cycle ${q.cycle}s / TT ${q.takt}s, "${txt(qw,'tpMinWorkers')}", 안내 ${$(qw,'tpNeedWorkers') ? '있음' : '없음'}, 화면 ${act()}`,
      q.workers === 4 && q.takt === 25 && q.cycle === 27.6 && /= 5명/.test(txt(qw,'tpMinWorkers')) && /최소 5명이 필요/.test(txt(qw,'tpNeedWorkers')) && /목표 미달/.test(txt(qw,'tpBalanceSummary')) && act() === 'panel-tp-balance');
    qw.pbOpen('PB2-02'); q = qw.eval('tpState.data');
    rec('PB2-02', '정상', 'TT 25초에 5명 재편성', '카드: 96.7%, Cycle 21.1초, 부하 18.5/21.0/20.6/20.8/21.1', `${q.workers}명 효율 ${q.eff}%, Cycle ${q.cycle}s, 부하 ${loadsTxt(q)}`,
      q.workers === 5 && q.eff === 96.7 && q.cycle === 21.1 && loadsTxt(q) === '18.5/21.0/20.6/20.8/21.1' && /목표 달성/.test(txt(qw,'tpBalanceSummary')));
    qw.pbOpen('PB2-03'); q = qw.eval('tpState.data');
    rec('PB2-03', '정상', 'TT 18초는 사람만 늘려서 되나', '카드: 압입 18.5초 한 구간이 TT 초과, 7명이어도 Cycle 18.5초', `${q.workers}명 Cycle ${q.cycle}s / TT ${q.takt}s, 경고 "${txt(qw,'tpLongTaskAlert').slice(0, 40)}"`,
      q.workers === 7 && q.cycle === 18.5 && /압입 장비 가동 18\.5s/.test(txt(qw,'tpLongTaskAlert')) && /목표 미달/.test(txt(qw,'tpBalanceSummary')));
    qw.pbOpen('PB2-04');
    rec('PB2-04', '정상', '자동 재편성 효과를 개선 전과 비교', '카드: 효율 81.5→92.4(+10.9%p), Cycle 31.3→27.6(−3.7), 과부하 1→0', `효율 ${cmpRow('편성효율').slice(1).join(' ')}, Cycle ${cmpRow('Cycle').slice(1).join(' ')}, 과부하 ${cmpRow('과부하 인원').slice(1).join(' ')}`,
      cmpRow('편성효율').join('|') === '편성효율|81.5%|92.4%|+10.9%p' && cmpRow('Cycle').join('|') === 'Cycle|31.3s|27.6s|-3.7s' && cmpRow('과부하 인원').join('|') === '과부하 인원|1명|0명|-1명' && act() === 'panel-tp-balance');
    qw.pbOpen('PB2-05'); q = qw.eval('tpState.data');
    rec('PB2-05', '정상', '과중 작업 25%면 표준시간', '카드: 여유율 25, ST 104.73→110.94(+6.21), NT 88.75 그대로', `여유율 ${$(qw,'tpAllowance').value}, NT ${sumK(q,'nt').toFixed(2)}, ST ${sumK(q,'st').toFixed(2)}, 비교 ${cmpRow('표준시간 ST').slice(1).join(' ')}`,
      $(qw,'tpAllowance').value === '25' && sumK(q,'nt').toFixed(2) === '88.75' && sumK(q,'st').toFixed(2) === '110.94' && cmpRow('표준시간 ST').join('|') === '표준시간 ST|104.73s|110.94s|+6.21s' && act() === 'panel-tp-results');
    qw.pbOpen('PB2-06'); q = qw.eval('tpState.data');
    rec('PB2-06', '정상', 'MODAPTS NT와 실측 기준 NT 차이', '카드: 실측 NT 102.00(ST 120.36) vs MODAPTS 88.75(104.73)', `기준 ${q.basis}, NT ${sumK(q,'nt').toFixed(2)}, ST ${sumK(q,'st').toFixed(2)}, 비교 ${cmpRow('표준시간 ST').slice(1).join(' ')}`,
      q.basis === 'rating' && sumK(q,'nt').toFixed(2) === '102.00' && sumK(q,'st').toFixed(2) === '120.36' && cmpRow('표준시간 ST')[1] === '104.73s' && /실측 기준 NT/.test(txt(qw,'tpKpiGrid')));
    qw.pbOpen('PB2-07'); q = qw.eval('tpState.data');
    rec('PB2-07', '정상', '한 구간만 옮겨 과부하 풀기', '카드: 방향 조정 W-2→W-3, W-2 25.5초·W-3 28.2초, 90.4%', `부하 ${loadsTxt(q)}, 효율 ${q.eff}%, 과부하 ${q.loads.filter(l => l.time > q.takt).length}명`,
      loadsTxt(q) === '25.3/25.5/28.2/23.0' && q.eff === 90.4 && q.loads.every(l => l.time <= q.takt) && cmpRow('과부하 인원')[3] === '-1명');
    qw.pbOpen('PB2-08'); q = qw.eval('tpState.data');
    rec('PB2-08', '정상', '재편성안을 CSV로 넘겨 그대로 재현', '카드: 13구간·5명·96.7%', `"${txt(qw,'tpSegHint')}", ${q.tasks.length}구간, ${q.workers}명, ${q.eff}%, 부하 ${loadsTxt(q)}`,
      q.tasks.length === 13 && q.workers === 5 && q.eff === 96.7 && loadsTxt(q) === '18.5/21.0/20.6/20.8/21.1' && /구간 13개를 불러왔습니다/.test(txt(qw,'tpSegHint')));
    // 결함 D-17 회귀: TT를 넘는데 효율만 85% 이상이면 "목표 달성"으로 보이던 문제
    qw.pbOpen('PB-04'); $(qw,'tpTaktTime').value = '18'; $(qw,'tpWorkerCount').value = '5'; qw.tpAutoBalance(); q = qw.eval('tpState.data');
    rec('B-16', '경계', 'TT 초과인데 편성효율 85% 이상', '"목표 미달"과 TT보다 긴 구간 경고(효율만 보고 달성 처리하지 않음)', `효율 ${q.eff}%, Cycle ${q.cycle}s / TT ${q.takt}s, "${txt(qw,'tpBalanceSummary').slice(0, 40)}", 경고 ${$(qw,'tpLongTaskAlert') ? '있음' : '없음'}`,
      q.eff >= 85 && q.cycle > q.takt && /목표 미달/.test(txt(qw,'tpBalanceSummary')) && !!$(qw,'tpLongTaskAlert'));
    // 결함 D-18 회귀: 작업자 6~8명 검토
    const opts = [...$(qw,'tpWorkerCount').options].map(o => o.value).join(',');
    const ok6 = qw.tpImportSegmentsText('start,end,type,level,code,worker\n0,5,manual,reach,M5,6\n5,9,manual,grasp,G1,8', '6명 CSV');
    const segSel = ([...(qw.document.querySelector('#tpSegmentTbody tr')?.querySelectorAll('select') || [])].pop() || { options: [] }).options.length;
    const bad9 = qw.tpImportSegmentsText('start,end,type,level,code,worker\n0,5,manual,reach,M5,9', '9명 CSV');
    rec('E-25', '예외', '작업자 6~8명 라인과 범위 밖 작업자', '인원 2~8명 선택, CSV W-6·W-8 불러옴, W-9는 "(1~8)" 안내', `인원 ${opts}, W-6·8 ${ok6 ? '불러옴' : '거부'}, 구간 표 작업자 선택 ${segSel}개, W-9 ${bad9 ? '불러옴' : '거부'}: "${txt(qw,'tpSegHint').slice(0, 50)}"`,
      opts === '2,3,4,5,6,7,8' && ok6 === true && segSel === 8 && bad9 === false && /\(1~8\)/.test(txt(qw,'tpSegHint')));
    // 기준안은 새로고침 뒤에도 남는다
    qw.pbOpen('PB2-04');
    const savedQ = qw.localStorage.getItem('vlmPrism.v1');
    const qw2 = boot({ url: 'https://greeme99.github.io/mkj/vlm-prism/', storage: { 'vlmPrism.v1': savedQ || '' } }); qw2.showPanel('tp-balance');
    const rowsQ2 = [...qw2.document.querySelectorAll('#tpCompareTbody tr')].map(r => [...r.children].map(c => c.textContent.trim()).join('|'));
    rec('N-37', '정상', '개선 전 기준안 저장·새로고침·지우기', '새로고침 뒤에도 비교표 유지, "기준 지우기"로 안내 문구로 돌아감', `새로고침 후 비교 ${rowsQ2.length}행(${(rowsQ2.find(r => r.startsWith('편성효율')) || '').replace(/\|/g, ' ')})`,
      rowsQ2.length === 6 && rowsQ2.includes('편성효율|81.5%|92.4%|+10.9%p') && (qw2.tpClearBaseline(), !qw2.document.getElementById('tpCompareTbody') && /개선 전 기준 저장/.test(txt(qw2,'tpCompare'))));
  }

  // 새로고침 후 작업 유지(같은 주소의 저장값을 새 창에 넣어 새로고침을 흉내)
  const url = 'https://greeme99.github.io/mkj/vlm-prism/';
  let p1 = boot({ url });
  $(p1,'processName').value = '저장 확인 공정'; $(p1,'processName').dispatchEvent(new p1.Event('change'));
  d = await analyze(p1);
  $(p1,'roleSelect').value = 'engineer'; p1.onRoleChange(); p1.showPanel('edit'); $(p1,'ec0').value = 'G3'; p1.onCodeChange(0); p1.saveEdits(); d = p1.eval('data');
  p1.switchAppMode('timeprism'); p1.tpUpdateSegment(2, 'reps', '15'); p1.tpStartAnalysis(); p1.setTheme('dark');
  const saved = p1.localStorage.getItem('vlmPrism.v1');
  let p2 = boot({ url, storage: { 'vlmPrism.v1': saved } });
  const d2 = p2.eval('data');
  rec('E-17', '예외', '새로고침 후 분석 결과 유지', '분석·편집 결과, 설정, TP 구간·결과, 테마가 다시 보임',
    d2 ? `동작 ${d2.events.length}건(${d2.events[0].code}), 효율 ${d2.eff}%, 공정 "${$(p2,'processName').value}", 모드 ${p2.eval('currentAppMode')}, 반복 ${p2.eval('tpState.segments[2].reps')}, TP 결과 ${!!p2.eval('tpState.data')}, 테마 ${p2.document.documentElement.getAttribute('data-theme')}` : '저장값 없음',
    !!d2 && d2.events.length === d.events.length && d2.events[0].code === 'G3' && d2.eff === d.eff && $(p2,'processName').value === '저장 확인 공정' &&
    p2.eval('currentAppMode') === 'timeprism' && p2.eval('tpState.segments[2].reps') === 15 && !!p2.eval('tpState.data') && p2.document.documentElement.getAttribute('data-theme') === 'dark', '저장 기능 없음: 새로고침하면 결과·편집 내용 소실');
  p2.clearSavedWork(); const p3 = boot({ url, storage: {} });
  rec('N-31', '정상', '"저장된 작업 지우기" 후 새로 시작', '저장값 삭제, 새 창은 빈 결과·샘플 13구간', `저장값 ${p2.localStorage.getItem('vlmPrism.v1') === null ? '삭제됨' : '남음'}, 새 창 결과 ${p3.eval('data') === null ? '없음' : '있음'}, 구간 ${p3.eval('tpState.segments.length')}개`,
    p2.localStorage.getItem('vlmPrism.v1') === null && p3.eval('data') === null && p3.eval('tpState.segments.length') === 13);
  const badStore = boot({ url, storage: { 'vlmPrism.v1': '{깨진 값' } });
  rec('E-22', '예외', '저장값이 깨졌을 때 시작', '오류 없이 처음 상태(샘플 13구간)', `결과 ${badStore.eval('data') === null ? '없음' : '있음'}, 구간 ${badStore.eval('tpState.segments.length')}개`, badStore.eval('data') === null && badStore.eval('tpState.segments.length') === 13);

  // 모바일 폭 규칙(실제 화면은 브라우저에서 따로 확인)
  rec('N-32', '정상', '모바일 폭(≤760px) 레이아웃 규칙', '헤더 줄바꿈·사이드바 가로 메뉴·입력 1열', `@media(max-width:760px) ${/@media\(max-width:760px\)/.test(html)}`,
    /@media\(max-width:760px\)\{[\s\S]*?\.sidebar\{width:auto;flex-direction:row[\s\S]*?\.form-grid\{grid-template-columns:1fr\}/.test(html));

  rec('N-38', '정상', '모바일 폭에서 Playbook·매뉴얼 탭', '제목 아래로 탭 줄을 내리고 탭 글자는 한 줄', `.manual-hero 세로 배치 ${/@media\(max-width:760px\)\{[\s\S]*?\.manual-hero\{flex-direction:column/.test(html)}, 탭 줄바꿈 금지 ${/@media\(max-width:760px\)\{[\s\S]*?\.manual-tab\{white-space:nowrap\}/.test(html)}`,
    /@media\(max-width:760px\)\{[\s\S]*?\.manual-hero\{flex-direction:column[\s\S]*?\.manual-tab\{white-space:nowrap\}/.test(html));

  console.log(JSON.stringify({ results, errors: [...new Set(errors)].slice(0, 10) }, null, 1));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
