# MKJ Projects & AX Platform

이 레포지토리는 **AssetHub(글로벌 설비·스페어파츠 관리 허브)**, **AX Platform**, **VLM Time Prism(동작분석·라인 밸런스 시스템)**, 그리고 주요 서브 프로젝트의 정적 웹 서비스 배포 소스를 포함합니다.

## 🚀 배포 정보 (Deployment Info)

- **GitHub Repository**: [https://github.com/greeme99/mkj](https://github.com/greeme99/mkj)
- **GitHub Pages (메인 · AssetHub)**: [https://greeme99.github.io/mkj/](https://greeme99.github.io/mkj/)
- **글로벌 설비·스페어파츠 관리 웹앱**: [https://greeme99.github.io/mkj/equipment_spareparts_webapp.html](https://greeme99.github.io/mkj/equipment_spareparts_webapp.html)
- **동작분석·라인 밸런스 시스템 (VLM Time Prism)**: [https://greeme99.github.io/mkj/vlm-prism/](https://greeme99.github.io/mkj/vlm-prism/)
- **AX Platform 경로**: `/ax_platform` (`ax_platform/index.html` 및 `/ax_platform.html`)
- **최신 커밋 배포 상태**: Active (`main` 브랜치 자동 동기화)

---

## 📦 주요 구성 (Included Web Apps)

- **`index.html` / `equipment_spareparts_webapp.html` / `설비_스페어파츠_관리_웹앱.html`** — AssetHub 글로벌 설비·스페어파츠 관리 허브 (11개 화면, `localStorage` 상태 저장, PSI 8주 예측, Alert Center, CSV/HTML 보고서 내보내기)
- **`ax_platform.html` / `ax_platform/`** — AX Platform 정적 웹 앱
- **`hr_dx.html` / `인사관리_표준화_병행_HR_AX_추진_로드맵.html`** — HR AX / DX 추진 로드맵
- **`equipment_spareparts.html` / `제조설비_Spare-Parts 관리_표준화 병행_AX_추진_로드맵.html`** — 제조설비 Spare-Parts 관리 AX 추진 로드맵
- **`vlm-prism/`** (`vlm-prism.html`은 같은 앱의 루트 사본) — VLM Time Prism 동작분석·라인 밸런스 시스템. 아래 [VLM Time Prism](#-vlm-time-prism-동작분석라인-밸런스-시스템) 절 참고
- **`sales_dashboard.html`**, **`life-wheel.html`**, **`pca.html`**, **`swm.html`** 등 서브 프로젝트 웹 앱

---

## 🔬 VLM Time Prism (동작분석·라인 밸런스 시스템)

제조 현장 영상을 MODAPTS 동작 코드로 분석하고, 구간 계측·표준시간·라인 밸런싱·개선 효과까지 한 화면에서 다루는 단일 HTML 앱입니다. 빌드 없이 GitHub Pages에서 바로 열립니다.

> **용어** — MODAPTS: 동작을 MOD 단위(1 MOD = 0.129초)로 매기는 표준시간 기법 · NT: 정미시간 · ST: 표준시간(NT × (1 + 여유율)) · TT: 택트타임 · PDF 여유율: 개인·피로·지연 여유

| 메뉴 | 하는 일 |
|---|---|
| MODAPTS · 업로드 & 분석 / 결과 / 편집 / 보고서 | 영상 → 동작 코드·효율·낭비 동작, 역할별 코드 수정, PDF 보고서 |
| Time Prism · 영상 계측 | 영상 위 클릭으로 구간 지정, 구간마다 **동작 열**(예: `M5 G1 M5`)과 횟수, 구간 CSV 불러오기·저장 |
| Gantt & 표준시간 | 작업자별 Gantt(블록 끌어 재배정), NT·ST, 실측 vs MODAPTS Gap |
| 라인 밸런싱 | 편성효율 85% 게이지, 과부하 작업자, **이론 최소 인원**, TT보다 긴 구간 경고, 자동 재편성, **개선 전후 비교표** |
| 3D ROI 시뮬레이션 | 부품통 거리 변경 → 이동 코드·연간 절감 시간 |
| 표준작업표 출력 | 표준작업조합표 CSV·JSON·PDF |
| Playbook 현장 사례 | **01 · 기본 분석**(PB-01~08), **02 · 수요 변동·재편성**(PB2-01~08) 카드와 "데모 열기" |
| 사용자 매뉴얼 | 앱 사용법, VLM·MODAPTS 산출 방식 |

- **작업 저장**: 분석 결과·구간·설정·개선 전 기준안은 브라우저 `localStorage`에 남습니다(영상 파일은 저장하지 않음).
- **샘플 파일**: [`vlm-prism/samples/`](vlm-prism/samples/) — 30초 조립 영상, 영상용 구간 CSV, 라인 13구간 CSV와 CSV 형식 설명
- **작업자 수**: 2~8명, 반응형(폭 760px 이하 모바일 배치), 다크·라이트·블루그린 테마

### 품질 점검 (E2E)

| 항목 | 위치 | 내용 |
|---|---|---|
| 시나리오 하네스 | [`vlm-prism/tests/e2e-harness.js`](vlm-prism/tests/e2e-harness.js) | jsdom으로 앱을 띄워 정상·예외·경계 **94건**을 실행(Playbook 카드의 결론 수치도 매번 재계산해 대조) |
| 판정 | [`vlm-prism/tests/check-results.js`](vlm-prism/tests/check-results.js) | 실패·스크립트 오류가 있으면 종료 코드 1, 요약 표 출력 |
| 자동 점검(CI) | [`.github/workflows/vlm-prism-e2e.yml`](.github/workflows/vlm-prism-e2e.yml) | `vlm-prism/**` 변경 PR·main push마다 실행, 루트 사본 동기화도 확인 |
| 시나리오 북 | [`vlm-prism/docs/E2E_시나리오북.md`](vlm-prism/docs/E2E_시나리오북.md) | 시나리오 결과, 결함 D-01~D-18 조치, Playbook 01·02 수치표 |
| 점검 절차(스킬) | [`.agents/skills/e2e-playbook/`](.agents/skills/e2e-playbook/) | 시나리오 작성 → 실행 → 결함 → 수정 → Playbook 등록 절차와 앱 프로필 |

로컬에서 돌리기:

```bash
npm install --prefix /tmp/harness jsdom@24.1.3
NODE_PATH=/tmp/harness/node_modules node vlm-prism/tests/e2e-harness.js vlm-prism/index.html > result.json
node vlm-prism/tests/check-results.js result.json
```

`vlm-prism/index.html`을 고친 뒤에는 루트 사본을 다시 만듭니다(샘플 링크 경로만 다름):

```bash
sed 's#href="samples/#href="vlm-prism/samples/#g' vlm-prism/index.html > vlm-prism.html
```

---

## 📌 최근 주요 업데이트 (Recent Updates)

1. **VLM Time Prism E2E 점검·Playbook (PR #1~#11, 2026-12-25~26)**:
   - e2e-playbook 스킬 적용, 시나리오 94건 통과, 결함 18건(D-01~D-18) 수정
   - 구간 하나에 여러 동작 코드를 붙이는 **동작 열**, 구간 CSV 불러오기·저장, `localStorage` 작업 저장, 모바일 배치
   - PR마다 E2E를 돌리는 **GitHub Actions CI**
   - **Playbook 현장 사례 01·02 탭**(16건, 데모 열기), 이론 최소 인원·TT 초과 구간 경고·개선 전후 비교표, 작업자 최대 8명
2. **AssetHub(글로벌 설비·스페어파츠 관리 허브) UI 전면 리디자인 (`26e7bab`)**:
   - 화이트·로열블루(`#2563eb`) 기반 SaaS 대시보드 레이아웃으로 전면 개편
   - 좌측 고정 사이드바(`AssetHub`), 접이식 `재고·PSI 분석` 그룹, `Alert Center` 실시간 건수 배지, 하단 `운영 데이터 허브` 카드 적용
   - `⌘K` 통합 검색창, 인라인 필터 및 `Export`(CSV) 버튼 추가
   - 대시보드 위젯 개편: 4열 KPI 카드, 글로벌 재고·가동률 영역/라인 차트, 3열 재고 건전성 핵심 지표 스트립, 사이트별 가동률 캡슐 막대 차트, PM 준수율 눈금형 반원 라디얼 게이지, AI Assistant 실행 액션 카드, 긴급 스페어파츠 요약 테이블
   - 기존 11개 화면 및 `localStorage` 저장·필터·PSI 수정·보고서 출력 기능 100% 유지
   - `equipment_spareparts_webapp.html`, `index.html`, `설비_스페어파츠_관리_웹앱.html` 3개 파일 동기화 및 GitHub Pages 배포 완료
3. **HR AX / DX 추진 로드맵 배포**:
   - `hr_dx.html` 및 `인사관리_표준화_병행_HR_AX_추진_로드맵.html` 추가
4. **브랜드 요소 정리 및 개인정보 마스킹**:
   - 상단 헤더 및 사이드바 로고 이미지, 특정 회사명 텍스트 제거
   - 사용자 목록 및 과제 진척 리포트 담당자 성명 표준 마스킹 적용
