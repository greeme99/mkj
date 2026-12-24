# MKJ Projects & AX Platform

이 레포지토리는 **AssetHub(글로벌 설비·스페어파츠 관리 허브)**, **AX Platform**, 그리고 주요 서브 프로젝트의 정적 웹 서비스 배포 소스를 포함합니다.

## 🚀 배포 정보 (Deployment Info)

- **GitHub Repository**: [https://github.com/greeme99/mkj](https://github.com/greeme99/mkj)
- **GitHub Pages (메인 · AssetHub)**: [https://greeme99.github.io/mkj/](https://greeme99.github.io/mkj/)
- **글로벌 설비·스페어파츠 관리 웹앱**: [https://greeme99.github.io/mkj/equipment_spareparts_webapp.html](https://greeme99.github.io/mkj/equipment_spareparts_webapp.html)
- **AX Platform 경로**: `/ax_platform` (`ax_platform/index.html` 및 `/ax_platform.html`)
- **최신 커밋 배포 상태**: Active (`main` 브랜치 자동 동기화)

---

## 📦 주요 구성 (Included Web Apps)

- **`index.html` / `equipment_spareparts_webapp.html` / `설비_스페어파츠_관리_웹앱.html`** — AssetHub 글로벌 설비·스페어파츠 관리 허브 (11개 화면, `localStorage` 상태 저장, PSI 8주 예측, Alert Center, CSV/HTML 보고서 내보내기)
- **`ax_platform.html` / `ax_platform/`** — AX Platform 정적 웹 앱
- **`hr_dx.html` / `인사관리_표준화_병행_HR_AX_추진_로드맵.html`** — HR AX / DX 추진 로드맵
- **`equipment_spareparts.html` / `제조설비_Spare-Parts 관리_표준화 병행_AX_추진_로드맵.html`** — 제조설비 Spare-Parts 관리 AX 추진 로드맵
- **`sales_dashboard.html`**, **`life-wheel.html`**, **`pca.html`**, **`swm.html`**, **`vlm-prism.html`** 등 서브 프로젝트 웹 앱

---

## 📌 최근 주요 업데이트 (Recent Updates)

1. **AssetHub(글로벌 설비·스페어파츠 관리 허브) UI 전면 리디자인 (`26e7bab`)**:
   - 화이트·로열블루(`#2563eb`) 기반 SaaS 대시보드 레이아웃으로 전면 개편
   - 좌측 고정 사이드바(`AssetHub`), 접이식 `재고·PSI 분석` 그룹, `Alert Center` 실시간 건수 배지, 하단 `운영 데이터 허브` 카드 적용
   - `⌘K` 통합 검색창, 인라인 필터 및 `Export`(CSV) 버튼 추가
   - 대시보드 위젯 개편: 4열 KPI 카드, 글로벌 재고·가동률 영역/라인 차트, 3열 재고 건전성 핵심 지표 스트립, 사이트별 가동률 캡슐 막대 차트, PM 준수율 눈금형 반원 라디얼 게이지, AI Assistant 실행 액션 카드, 긴급 스페어파츠 요약 테이블
   - 기존 11개 화면 및 `localStorage` 저장·필터·PSI 수정·보고서 출력 기능 100% 유지
   - `equipment_spareparts_webapp.html`, `index.html`, `설비_스페어파츠_관리_웹앱.html` 3개 파일 동기화 및 GitHub Pages 배포 완료
2. **HR AX / DX 추진 로드맵 배포**:
   - `hr_dx.html` 및 `인사관리_표준화_병행_HR_AX_추진_로드맵.html` 추가
3. **브랜드 요소 정리 및 개인정보 마스킹**:
   - 상단 헤더 및 사이드바 로고 이미지, 특정 회사명 텍스트 제거
   - 사용자 목록 및 과제 진척 리포트 담당자 성명 표준 마스킹 적용
