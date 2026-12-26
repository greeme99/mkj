# vlm-prism 샘플 파일

동작분석·라인 밸런스 시스템(`vlm-prism/index.html`)을 바로 따라 해 볼 수 있는 샘플입니다. 앱 업로드 화면의 "샘플 파일" 링크에서도 내려받을 수 있습니다.

| 파일 | 용도 | 쓰는 곳 |
|---|---|---|
| `sample-assembly-30s.mp4` | 6초 조립 사이클 5회(부품통 → 지그 → 검사대 → 복귀)를 도형으로 그린 30초 영상. 640×360, 24fps, 약 68KB | MODAPTS 업로드 & 분석, Time Prism 영상 계측 |
| `sample-assembly-30s-segments.csv` | 위 영상 첫 사이클(0~6초) 계측 구간 5개, 동작 열 예시 3개 포함(NT 5.03초 / 관측 6.0초) | Time Prism → 계측 구간 목록 → "구간 CSV 불러오기" 후 Preview |
| `tp-segments-sample.csv` | 타이어 조립 라인 13구간·작업자 4명(관측 합 102.0초). 앱의 "샘플 구간 불러오기"와 같은 값 | Time Prism → "구간 CSV 불러오기" → 분석 실행 |

## 따라 하기

1. **MODAPTS**: 업로드 & 분석에서 `sample-assembly-30s.mp4`를 올리고 "분석 시작"을 누릅니다. 결과는 같은 영상·같은 설정이면 늘 같게 나옵니다.
2. **Time Prism 계측**: Time Prism 탭에서 같은 영상을 올리고, 영상 위 좌클릭으로 시작·종료를 찍은 뒤 우클릭 메뉴의 "구간 추가"를 씁니다. 휠은 0.1초씩 이동합니다.
3. **CSV로 한 번에**: "구간 CSV 불러오기"로 `sample-assembly-30s-segments.csv`를 불러오고 "Preview"로 구간을 재생해 봅니다.
4. **라인 밸런싱**: `tp-segments-sample.csv`를 불러와 분석하면 W-2 과부하(31.3초 > TT 30초), 편성효율 81.5%가 나옵니다. "자동 재편성"을 누르면 92.4%로 올라갑니다.

## CSV 형식

```
start,end,type,level,code,seq,reps,worker,desc
0.00,2.00,manual,reach,M5,M5 G1 M5,1,1,부품통에서 지그로 부품 이동
3.00,4.50,manual,reach,M4,,3,2,검사대로 이동
```

- `type`: manual(수작업) · machine(설비) · walk(보행) · wait(대기). 한글 이름도 받습니다.
- `level`: reach · grasp · place · adjust · inspect · press · wait. 한글 이름도 받습니다.
- `code`: 대표 MODAPTS 코드(M1~M6, G0·G1·G3, P0·P2·P5, R2, A14, E2, F1).
- `seq`: 동작 열. 구간 1사이클의 코드를 순서대로 공백으로 띄워 적습니다(예: `M5 G1 M5`). 비우면 `code` 1개로 계산합니다.
- `reps`: 동작 열(또는 code)을 반복한 횟수(1~999). 비우면 구간 길이 ÷ 동작 열 1회 시간으로 추정합니다. MODAPTS 기준 NT = 동작 열 MOD 합 × 0.129초 × 횟수.
- `worker`: 1~8(W-1~W-8). `desc`: 작업 설명(쉼표가 있으면 큰따옴표로 감쌉니다).
- `#`으로 시작하는 줄은 설명으로 보고 건너뜁니다. 앱의 "구간 CSV 저장"이 같은 형식으로 저장합니다.

영상은 ffmpeg로 그린 합성 영상이며 실제 현장 영상이 아닙니다.
