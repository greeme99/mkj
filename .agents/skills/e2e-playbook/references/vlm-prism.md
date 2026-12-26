# vlm-prism 적용 프로필 (동작분석 & 라인 밸런스 시스템)

e2e-playbook 범용 절차를 `vlm-prism`(영상 기반 MODAPTS 동작분석 + Time Prism 라인 밸런싱) 앱에 쓸 때의 기준이다.
범용 절차(`phases.md`, `checklist.md`)는 그대로 두고, 이 파일이 화면·데이터·현장 기준을 덧붙인다.

## 1. 앱 구조 (2026-12-25 기준, 종합 점검 PR 반영)
- 단일 HTML 앱: `vlm-prism/index.html` (루트 `vlm-prism.html`은 사본. 고칠 때 함께 맞추되, 샘플 링크만 `href="samples/` → `href="vlm-prism/samples/`로 바꾼다: `sed 's#href="samples/#href="vlm-prism/samples/#g' vlm-prism/index.html > vlm-prism.html`).
- 운영 주소: https://greeme99.github.io/mkj/vlm-prism (GitHub Pages, main 브랜치 루트를 그대로 배포).
- 빌드·패키지·CI 없음. 외부 스크립트는 CDN(Chart.js 4.4, html2canvas 1.4, jsPDF 2.5).
- 분석은 시뮬레이션이다. 실제 VLM·OpenCV·Mediapipe 호출은 없고, `buildData()`가 정해진 동작 패턴(PATTERNS)으로 영상 길이를 채운다. 시드 난수라 같은 영상 길이·설정이면 결과가 같고, 마지막 동작은 영상 길이에서 자른다.
- 저장: 설정·분석·편집·TP 구간·TP 결과·테마·역할·모드를 localStorage `vlmPrism.v1`에 저장하고 시작할 때 복원한다(영상 파일 제외). 시작 코드 `initApp()`은 스크립트 맨 끝에서 부른다(복원이 뒤쪽 상수를 쓰므로).
- 재실행: `vlm-prism/tests/e2e-harness.js` (jsdom). 사용법은 파일 머리말. 판정은 `vlm-prism/tests/check-results.js`(실패·오류가 있으면 종료 코드 1).
- CI: `.github/workflows/vlm-prism-e2e.yml`이 PR·main 푸시마다 사본 동기화 확인 + 하네스 + 판정을 돌린다. 시나리오를 더하면 하네스에 `rec(...)`를 넣고 시나리오 북을 다시 만든다.

### 화면 (라우트 없음, `showPanel(id)` 패널 전환)
| 모드 | 패널 id | 메뉴 | 핵심 함수 |
|---|---|---|---|
| MODAPTS | `panel-upload` | 업로드 & 분석 | `loadVideo`, `startAnalysis`, `buildData` |
| MODAPTS | `panel-results` | 분석 결과 | `renderResults`, `renderTimeline`, `renderCharts`, `renderWaste` |
| MODAPTS | `panel-edit` | MODAPTS 편집(엔지니어·PE만) | `renderEdit`, `calcEditSum`, `saveEdits` |
| MODAPTS | `panel-report` | 보고서 & 내보내기 | `renderReport`, `exportCSV/JSON`, `exportReportPDF` |
| Time Prism | `panel-tp-upload` | 영상 계측 | `tpLoadVideo`, 마크·구간, `tpSeedSegments` |
| Time Prism | `panel-tp-results` | Gantt & 표준시간 | `tpBuildData`, `tpRenderGantt`, 드래그 `tpDropTask` |
| Time Prism | `panel-tp-balance` | 라인 밸런싱 | `tpComputeBalance`, `tpAutoBalance` |
| Time Prism | `panel-tp-sim` | 3D ROI 시뮬레이션 | `tpModCodeByDistance`, `tpRenderSimulation` |
| Time Prism | `panel-tp-report` | 표준작업표 출력 | `tpRenderReport`, `tpExportCSV/JSON` |
| 공통 | `panel-manual` | 사용자 매뉴얼(모드별 내용) | `renderManualContent` |
| 공통 | 모달 `refModal` | MODAPTS 코드표(16개) | `showRef` |

상단: 모드 탭(MODAPTS / Time Prism), 테마 3종(dark·light·bluegreen), 역할(운영자·엔지니어·PE), 사이드바 접기.
패널은 URL이 없으므로 플레이북 메뉴 경로의 마지막 단계는 "모드 탭 > 메뉴 이름 (> 버튼 이름)"으로 적는다.

### 계산 규칙 (산출 기준)
| 값 | 식 | 위치 |
|---|---|---|
| 동작 시간 | 분석: 패턴 MOD × 0.129 × (1 ± 9% 시드 변동), 영상 길이에서 자름 / 편집: 코드를 안 바꾼 동작은 관측 시간 유지, 바꾸거나 새로 넣은 동작은 MOD × 0.129 | `buildData`, `editRowDuration` |
| 표준시간(MODAPTS) | 표준 MOD × 0.129 | `buildData` |
| 효율(MODAPTS) | 표준시간 ÷ 실제 작업 시간 × 100 (결과·편집 미리보기·저장 모두 같은 식) | `buildData`, `calcEditSum`, `saveEdits` |
| 낭비 판정 | MOD ≥ 5, G3, A14 | `buildData` |
| NT(Time Prism) | MODAPTS 기준: 동작 열(비우면 대표 코드) MOD 합 × 0.129 × 반복 횟수 / 실측 기준: 관측 시간 | `tpBuildData`, `tpSeqOf` |
| ST | NT × (1 + PDF 여유율) | `tpBuildData` |
| 편성효율 | Σ관측 시간 ÷ (작업자 수 × 최대 부하) × 100, 목표 85% | `tpComputeBalance` |
| 이동 코드(ROI) | ≤2.5 M1, ≤5 M2, ≤15 M3, ≤30 M4, ≤45 M5, 그 위 M6 (cm) | `tpModCodeByDistance` |
| 연간 절감 | 사이클당 절감 초 × 일 생산량 × 250일 ÷ 3600 | `tpRenderSimulation` |

### 데모 데이터
| 이름 | 내용 | 비고 |
|---|---|---|
| Time Prism 샘플 구간 | `TP_SAMPLE_SEGMENTS` 13건(타이어 조립 라인, 4명, 관측 합 102.0s, 반복 횟수 포함 NT 88.75s) | 화면 열면 자동 적재, 영상 없이 바로 분석 가능. `samples/tp-segments-sample.csv`와 같은 값 |
| MODAPTS 동작 패턴 | `PATTERNS` 5종을 영상 길이만큼 반복 | 영상이 없으면 18초 데모로 분석(PR #2부터) |
| 샘플 영상 | `samples/sample-assembly-30s.mp4`: 6초 조립 사이클 5회 도형 영상(30초, 640×360) | 업로드 화면 링크로 내려받음. 첫 사이클 구간은 `samples/sample-assembly-30s-segments.csv` |
| 구간 CSV 형식 | `start,end,type,level,code,seq,reps,worker,desc`(`seq`·`reps`·`desc`는 생략 가능), `#` 줄은 설명 | "구간 CSV 불러오기·저장"(`tpImportSegmentsText`, `tpExportSegmentsCSV`) |

## 2. 동작분석·라인 밸런싱 시나리오 축
시나리오는 "계측 → 분석 → 보정 → 편성 → 출력" 한 바퀴를 단위로 만든다.

| 축 | 볼 것 | 근거 화면·코드 |
|---|---|---|
| 계측 | 영상 길이·FPS·구간 시작/종료가 결과 시간에 그대로 이어지는지 | 업로드, 영상 계측 |
| 코드 매핑 | 동작 → MODAPTS 코드 → MOD → 초 환산이 화면마다 같은지 | 결과, 편집, 코드표 |
| 표준시간 | 표준 MOD, PDF 여유율, NT 기준(이론/실측) 바꿀 때 KPI·문구가 따라가는지 | 업로드 설정, TP 설정 |
| 낭비 | M5·M6·G3·P5·A14와 보행·대기가 낭비로 잡히고 개선 힌트가 맞는지 | 결과, Gantt |
| 편성 | 작업자 수·TT·드래그·자동 재편성 후 부하·편성효율·과부하 표시 | Gantt, 라인 밸런싱 |
| 여유시간 | EST·EFT·LST·LFT·TF·FF·DF가 작업자 병렬 편성을 반영하는지 | 라인 밸런싱 |
| 개선 효과 | 거리 → 이동 코드 → 절감 초 → 연간 시간 환산 | 3D ROI |
| 역할 | 운영자는 보기·출력만, 엔지니어·PE는 코드 보정 | 역할 선택 |
| 출력 | CSV·JSON·PDF 값이 화면과 같고, 쉼표·따옴표가 깨지지 않는지 | 보고서, 표준작업표 |

## 3. 추가 체크리스트 (범용 `checklist.md`에 더해)
- [ ] 같은 영상·같은 설정으로 다시 분석하면 같은 결과가 나온다(난수 없는 데모).
- [ ] 입력 오류(표준 MOD 0·음수, TT 0, 여유율 범위 밖, 종료<시작)는 조용히 바꾸지 않고 안내한다.
- [ ] 동작이 0건이어도 효율이 Infinity·NaN으로 보이지 않는다.
- [ ] 결과 화면 효율과 편집 화면 "수정 후 효율"이 편집 전에는 같다.
- [ ] 작업자 수를 줄이면 범위 밖 구간을 알려 주고 재배치를 요구한다.
- [ ] 여유시간 표는 작업자별 병렬 편성을 반영하고 음수가 없다.
- [ ] 운영자 역할은 어떤 경로로도 코드를 저장할 수 없다.
- [ ] 동작 설명에 따옴표·쉼표·`<`가 있어도 화면·CSV가 깨지지 않는다.
- [ ] `vlm-prism/index.html`과 `vlm-prism.html`이 샘플 링크 경로 외에는 같다.
- [ ] 새로고침해도 분석·편집·구간이 남고, "저장된 작업 지우기"로 처음 상태가 된다. 깨진 저장값으로도 시작된다.
- [ ] 구간 CSV는 저장 → 불러오기 왕복으로 값이 같고, 잘못된 행이 있으면 불러오지 않고 행 번호를 알려 준다.
- [ ] 760px 이하 폭에서 헤더·메뉴·입력이 가로로 넘치지 않는다.

## 4. Playbook 01·02 (앱 메뉴 "🧭 Playbook 현장 사례", 01·02 탭)
- 01 기본 분석(PB-01~08, `PLAYBOOK_01`), 02 수요 변동·라인 재편성 what-if(PB2-01~08, `PLAYBOOK_02`). 탭 전환은 `showPlaybookTab('01'|'02')`.
- 결론 수치는 하네스 PB-01~08·PB2-01~08이 데모(`pbOpen`)를 다시 열어 확인한다. 질문·수치 표는 `vlm-prism/docs/E2E_시나리오북.md` 6·7절.
- 02 데모는 `pbTpWhatIf(fields)`로 샘플 13구간에 설정만 바꿔 분석하고, 비교가 필요하면 `tpSaveBaseline()` 뒤 변경한다.
- 새 사례를 넣을 때: ① 샘플 데이터로 재현되는 데모 함수 작성 ② 계산값을 jsdom으로 구해 카드 결론에 적기 ③ 하네스에 `rec('PBn-xx', ...)`로 같은 값을 대조 ④ 시나리오 북 표 갱신. 사례를 돌리다 막히는 기능은 결함(D-xx)으로 기록하고 회귀 시나리오를 함께 넣는다.
- 데모는 기본 설정·기준안 없음으로 되돌린 뒤 샘플을 넣는다. 내 작업이 있으면 `pbConfirm()`이 확인 창을 띄운다.

참고 자료(조사 대상): MODAPTS(International MODAPTS Association) 코드 체계, 표준작업조합표(토요타 생산방식), 라인 밸런싱(편성효율·사이클타임), PDF 여유율 기준.
