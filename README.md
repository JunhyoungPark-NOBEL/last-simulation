# 라스트시뮬레이션 — 프로토타입

멸망의 경로를 설계하고, 인류의 방어가 뚫리는 자리를 찾아내는 시뮬레이션 게임.
기획서 `기획서/08_개발계획.md` 의 0~1단계 구현물이다: 시뮬레이션 코어와, 생물 계열 한 시나리오로 플레이할 수 있는 수직 단면.

## 플레이하기

| 어디서 | 방법 |
|---|---|
| 웹사이트 | <https://junhyoungpark-nobel.github.io/last-simulation/> 을 연다. PC·휴대폰 어디서나 된다. |
| 안드로이드 앱 | [last-simulation.apk](https://github.com/JunhyoungPark-NOBEL/last-simulation/releases/latest/download/last-simulation.apk) 를 휴대폰에서 내려받아 설치한다. 처음 한 번은 "출처를 알 수 없는 앱 설치"를 허용해야 한다. |
| PC (설치 없이, 오프라인) | [last-simulation.html](https://github.com/JunhyoungPark-NOBEL/last-simulation/releases/latest/download/last-simulation.html) 을 내려받아 더블클릭한다. 파일 하나에 게임 전체가 들어 있다. |
| 앱처럼 설치 (PC·휴대폰) | 웹사이트를 연 뒤 브라우저의 "설치 / 홈 화면에 추가"를 누른다. 한 번 연 뒤에는 오프라인에서도 열린다. |
| 직접 빌드 | `npm run build` → `dist/`(웹사이트)와 `release/라스트시뮬레이션.html`(파일 하나). `npm run serve` 로 같은 와이파이의 휴대폰에서도 열 수 있다. |

`main` 에 올릴 때마다 GitHub Actions(`.github/workflows/build.yml`)가 검사 → 웹사이트 배포 → Android APK 빌드 → 내려받기 페이지 갱신을 한다.
APK 는 PC 에 JDK·Android SDK 없이 클라우드에서 만든다. (Capacitor 가 `dist/` 를 앱 안에 담는다)
APK 는 저장소 비밀값에 등록한 고정 키로 서명한다. 그래서 새 버전을 기존 앱 위에 덮어 깔 수 있고 기록이 남는다. 키 원본은 저장소에 올리지 않는다.

처음 켜면 튜토리얼을 권한다. 2분짜리 첫 판 위에서 화면 요소를 하나씩 짚어 준다. 시작 화면의 "튜토리얼" 버튼으로 다시 볼 수 있다.
화면 색은 어두운 색과 밝은 색 두 벌이 있고, 시작 화면의 "설정"이나 게임 안 메뉴에서 바꾼다.

조작: 지구본은 끌어서 돌리고, 휠·두 손가락으로 확대한다. 권역을 누르면 상세가 뜬다.
`Space` 재생/정지 · `1` `2` `3` 속도 · `G` 설계 · `Tab` 지구/기둥 보기 · `Esc` 닫기.

## 개발

Node.js 24 이상이 필요하다.

```
npm install
npm run dev            # 개발 서버 (http://127.0.0.1:5173)
npm run build          # dist/ (웹사이트·설치형 웹앱) + release/라스트시뮬레이션.html (파일 하나)
npm run serve          # 빌드 결과를 같은 네트워크의 다른 기기에서도 열 수 있게 띄운다 (4173)
npm test               # 단위 테스트 + 결정성 검증
npm run sim            # 헤드리스로 한 판 (예: npm run sim -- --origin O2 --prep awakened --bot cascade --log)
npm run balance        # 밸런스 보고서 (예: npm run balance -- --seeds 40 --ablate)
npm run balance:quick  # 짧은 밸런스 표 (예: npm run balance:quick -- --seeds 10)
npm run icons          # 앱 아이콘 다시 그리기
npm run typecheck
```

## 구조

```
packages/sim-core   화면과 분리된 순수 TS 시뮬레이션. 고정 틱(= 하루), 시드 난수, 결정적.
  types.ts            세계 모델과 실행 상태. World 는 전부 JSON 직렬화 가능
  tuning.ts           조정 가능한 수치 모음
  rng.ts              시드 난수 (상태는 World.rng 정수 하나)
  pillars.ts          일곱 기둥의 의존망과 연쇄, 붕괴에 따른 사망
  bio.ts              생물 계열 플러그인: 구획 모형 + 고유 규칙 '숙주 소진', 피난처
  humanity.ts         인류의 대응: 가시성 → 노출 → 경보 → 정책 → 프로젝트 → 접종
  discovery.ts        취약점 발견과 통찰
  grade.ts            결과 등급 판정 (D·C·B·A·S) 과 평가 점수
  engine.ts           세계 생성, 틱, 노드 획득
packages/content    정적 데이터: 24권역, 12피난처, 세계 준비도, 생물 노드, 프로젝트, 취약점, 문구, 스키마 검증
packages/balance    헤드리스 봇 4종(은밀형·속공형·연쇄형·지구전형), 한 판 실행기, 밸런스 보고서
apps/game           화면
  screens/            시작(Setup) · 플레이(Play) · 결과(Result)
  components/Globe    구형 지구 (Canvas 정사영, 끌기·확대·터치)
  components/Hud      상단 띠, 하단 HUD, 권역 카드, 서랍(인류 대응·피난처·일지·되감기·메뉴)
  components/CausalGraph  설계 화면 (인과 그래프)
  components/Tutorial     첫 판 튜토리얼의 말풍선과 강조 테 (단계 정의는 tutorial.ts)
  components/SystemView   기둥 보기 (의존망 + 권역별 표)
  settings.ts         기기에 남는 화면 설정 (화면 색)
  styles.css          색은 전부 변수. 밝은 화면 색은 [data-theme=light] 가 덮어쓴다
  public/             설치 정보(manifest), 오프라인 캐시(sw.js), 아이콘
scripts/            아이콘 생성, 파일 하나로 묶기, Android 앱 아이콘·시작 화면 입히기
.github/workflows/  검사 · 웹사이트 배포 · APK 빌드
capacitor.config.json  Android 앱 설정 (앱 이름·식별자)
기획서/             기획 문서
```

## 설계 원칙 (코드에서 지키는 것)

- **결정성**: 시뮬레이션 안에서는 `Math.random` 과 현재 시각을 쓰지 않는다. 같은 시드 + 같은 조작 = 같은 결과.
- **상태와 데이터의 분리**: `World`(상태)에는 `Content`(데이터)를 넣지 않는다. 체크포인트는 `World` 를 통째로 복제한다.
- **계열당 고유 규칙은 하나**: 생물 계열은 '숙주 소진'.
- **문자열 분리**: 코어는 일지에 코드와 인자만 남기고, 문장은 `packages/content/src/text.ts` 에서 만든다.
- **콘텐츠 안전**: 노드와 도감은 공개 문헌의 개념 수준까지만. 실행 가능한 위해 정보는 싣지 않는다.
- **수치의 이력**: 밸런스 수치를 바꾸면 `packages/balance/BALANCE_LOG.md` 에 이유와 결과를 남긴다.
- **화면**: 지구가 화면 전체를 쓰고 HUD 가 그 위에 얹힌다. 늘 보이는 글자는 적게, 자세한 것은 눌렀을 때만.
  색의 뜻은 셋 — 주황(병원체) · 청록(인류의 대응) · 금색(통찰). 화면 색(어두운·밝은)이 바뀌어도 뜻은 같다.
- **말투**: 플레이어에게 보이는 설명은 존댓말로 쓴다.

## 밸런스 현황

목표 달성률(시드 10개 × 봇 4종): 방심 84% / 현재 59% / 각성 28% / 요새 13% (목표 80 / 55 / 30 / 10).
아직 목표에서 먼 것은 `packages/balance/BALANCE_LOG.md` 에 적어 두었다.

- 노드 하나를 빼면 달성률이 크게 떨어지는 노드가 있다 (목표: 15%p 이내).
- '설계 병원체' 발원은 세계 준비도와 거의 무관하게 강하다.
- 판이 항상 마지막 날까지 간다 (후반 대기 시간 미측정).

## 기획서와 달라진 점

- 제목을 **라스트시뮬레이션**으로 확정했다 (가제 《최후의 리허설》).
- 화면 방향을 바꿨다. 기획서 07 의 "청사진 관제 콘솔 + 여러 패널" 대신, 지도 중심 HUD 와 큰 버튼, 낮은 글자 밀도로 간다.
  휴대폰(세로·가로)과 터치 조작을 처음부터 지원한다.
- 콘텐츠를 YAML 이 아니라 타입이 붙은 TS 모듈로 두었다. 스키마 검증은 `validateContent()` 와 테스트가 맡는다.
  노드가 수백 개로 늘어 편집 도구가 필요해지는 시점에 YAML/JSON 으로 옮긴다.
- 개연성 게이지와 분기 토큰은 기획서에서 2단계지만, 단순한 형태로 미리 넣었다.
- 지금 있는 것은 "멸망 설계" 모드의 생물 계열뿐이다. "살아남기" 모드(시설·연구·수호자·턴제 전투)는 기획서의 3단계라 아직 없다.
- 결과 등급 S′(영구 종속)는 인공지능 계열 전용이라 2단계에서 추가한다.
