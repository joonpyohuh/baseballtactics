# BT — Baseball Tactics

모바일 세로 화면용 싱글플레이 야구 오토배틀러. 상점에서 선수를 영입하고, 같은 선수 3명으로 승급시키고, 구단별 **TEAM CHEMISTRY**를 맞춰 AI 구단과 3이닝 자동 경기를 치른다. 5스테이지 × 5라운드(25경기)를 버티고 마지막 경기를 이기면 우승.

## 실행

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
```

Node 20+ (개발 환경: Node 24). Python 3 + Pillow + SciPy는 에셋을 다시 뽑을 때만 필요.

## 게임 규칙 요약

| 항목 | 값 |
|---|---|
| 시작 | HP 100 · 2G · Lv.2 · 1코 1성 선수 10명(유효 라인업) |
| 라인업 | P + C/1B/2B/3B/SS/LF/CF/RF + DH = 10명, 타순 9명 |
| 포지션 수비 보정 | 주포지션 100% · 부포지션 85% · 그 외 50% · 투수↔야수 금지 |
| 합성 | 1성×3 → 2성(×1.2), 2성×3 → 3성(×1.5), 연쇄·벤치 만석 구매 지원 |
| 수입 | 기본 2/3/4/5G, 승리 +1, 이자 10G당 1(최대 5), 연승·연패 2-3:+1 / 4:+2 / 5+:+3 |
| 상점 | 5칸 · 리롤 2G · 잠금 · 유한 선수 풀(1~5코: 30/25/18/10/9장) |
| 레벨 | 경기당 +2XP, 4G로 +4XP, 최대 10, 레벨별 확률표 |
| 패배 피해 | `스테이지×2 + min(점수차,5)×2` |
| 케미 | 같은 구단 필드 선수 2/4/6/8/10명, 최고 단계만 적용, 벤치·성급 무관 |

## 프로젝트 구조

```
sim/            순수 게임 엔진 (React/DOM/Math.random 금지 — eslint로 강제)
  types.ts        모든 상태·커맨드·이벤트 타입
  data.ts         data/*.json 로더 + DATA_VERSION 해시
  rng.ts          시드 RNG(mulberry32) + 스트림(shop 등)
  commands.ts     apply(state, cmd) — 상태 변경의 유일한 경로
  state.ts        createGame(seed), 저장 검증
  economy.ts shop.ts merging.ts lineup.ts chemistry.ts
  match.ts        타석 단위 3이닝 시뮬레이션 (이벤트 로그 출력)
  opponent.ts     스테이지별 AI 구단 생성
  advisor.ts      기대득점 기반 팀 전력 평가 + 케미 고려 추천 라인업
data/           밸런스·콘텐츠 (코드 수정 없이 조정)
  teams.json players.json chemistry.json traits.json economy.json match.json opponents.json
store/gameStore.ts   Zustand: 커맨드 디스패치, 이펙트, LocalStorage 저장
components/game/     화면(메뉴/준비/경기/결과/종료)과 시트
lib/client/          에셋 경로 규칙, 필드 좌표계, Web Audio 효과음
scripts/prepare-assets.py   에셋 전처리
tools/gen-players.ts        선수 150명 생성기
tools/harness/              CLI 하네스 + 봇
tests/ (Vitest)  e2e/ (Playwright)
```

## 에셋

원본 시트 7장은 `public/assets/source/`에 있다. `npm run assets`가 재실행 가능한 전처리를 수행한다.

- 유니폼 50장: 시트의 행 밴드마다 열 알파 최소점으로 세로 컷 → 슬롯 내 최대 불투명 컴포넌트 → 밑단 폭이 급감하는 행에서 라벨 분리. 원본 알파 유지(검은 픽셀 제거 없음). → `uniforms/{teamId}-{cost}.webp`
- 카드 프레임 5종 + 카드 뒷면 + 유니폼 아이콘 → `cards/`
- 이벤트 콜아웃(안타/2루타/3루타/홈런/삼진/볼넷/도루/TEAM CHEM), 코스트 별, 케미 배너 → `effects/` (가장자리 페더링)
- BT 로고(밝기/적색 키잉) → `logos/`
- 검수용 컨택트 시트: `.harness/assets-contact.png`

경로는 `lib/client/assets.ts`에서 `(teamId, cost)`로만 만든다. 선수 데이터에 이미지 경로가 없다. 이미지 로드 실패 시 구단 컬러 SVG 유니폼으로 대체.
카드는 프레임 에셋의 빈 슬롯(실드·네임바·포지션 박스·스탯줄)에 실제 데이터를 채우고, 5코 프레임의 고정 "No.42"는 실제 등번호로 마스킹한다.
첨부되지 않은 "비주얼 디렉션 가이드", "야구장 경기 화면 콘셉트" 대신 야구장은 SVG로 재구성했다(`components/game/FieldSvg.tsx`).

## 데이터 수정

- **선수**: `data/players.json`을 직접 고치면 된다. 처음부터 다시 만들려면 `npx tsx tools/gen-players.ts`(고정 시드, 덮어씀).
- **팀 케미스트리**: `data/chemistry.json`. 단계마다 `effects` 배열을 그대로 엔진이 해석한다. 효과 종류(`sim/types.ts`의 `Effect`):
  `stat`(능력치 %), `outcome`(타석 결과 가중치 %, 조건 `risp/late/trailing/runnersOn/twoOuts`), `allow`(우리 투수·수비가 허용하는 결과 %), `defense`, `advance`, `steal`, `stretch`(단타→2루타), `afterHR`, `kStack`, `fatigue`, `hitChain`, `comeback`, `pierce`.
- **서브 시너지**: `data/traits.json` (같은 DSL, 투수 특성은 1명 발동).
- **경제/확률**: `data/economy.json`. **경기 모델**: `data/match.json`(기본 가중치, 민감도, 확률 하한/상한, 진루·도루·피로). **AI 난이도**: `data/opponents.json`(스테이지별 코스트 분포, 성급 확률, 코어 인원, `talent`, `handicap`).

## 테스트 · 하네스

```bash
npm run typecheck && npm run lint
npm test                                    # Vitest 51개
npm run e2e                                 # Playwright, 390×844 / 360×800
npm run harness -- match --seed 42          # 박스스코어 + 이벤트 로그
npm run harness -- determinism --seed 42 --runs 20
npm run harness -- balance -n 600           # 등급/코스트/케미/AI 승률표
npm run harness -- economy -n 150 [--chem]  # 봇 풀시즌: 스테이지별 승률, 수입, HP 곡선
node tools/shots.mjs http://localhost:3210 390 844   # 모바일 스크린샷 → .harness/
```

개발 빌드에서는 `window.__bt.dispatch(cmd)`로 UI와 같은 커맨드를 주입할 수 있다(E2E용). 프로덕션에서는 `Dev*` 커맨드가 차단된다.

## 계정 · 관리자 콘솔 · DB

- 비회원은 바로 플레이(익명 쿠키 ID로 집계). 회원가입은 아이디/비밀번호/비밀번호 확인.
- `/admin`: 관리자만 접근. 가입자·비회원 수, 전환, 7일 활성, 누적 경기, 우승, 14일 유입 차트, 플레이어별 기록, 최근 활동.
- 저장소: `POSTGRES_URL`이 있으면 Supabase Postgres(`lib/server/store.ts`), 없으면 메모리(로컬·E2E용 — 운영 DB 오염 방지).
- 스키마: `supabase/migrations/*.sql` → `node --env-file=.env.supabase.local tools/db-migrate.mjs`. 모든 테이블 RLS 활성·정책 없음 → 공개 anon 키로 접근 불가, 서버에서만 읽고 씀.
- 필요한 환경변수(Vercel): Supabase 연동이 주입하는 `POSTGRES_URL` 등 + `ADMIN_ID`, `ADMIN_PASSWORD_HASH`(scrypt, `lib/server/auth.ts`의 `hashPassword` 형식), `SESSION_SECRET`. 비밀번호 평문은 어디에도 저장하지 않는다.

## 배포

정적 프리렌더 페이지 1개 + manifest. 서버 API 없음. Vercel에 그대로 배포 가능(`next build`).

## 현재 구현 범위

선수 영입/판매/리롤/잠금/XP, 자동·연쇄 합성, 유한 풀(예약·반환), 포지션 보정, 탭-탭 배치·교체, 타순 편집(교환/위아래/추천), 케미 고려 추천 라인업, 팀 케미 10종 × 5단계 + 서브 시너지 11종(엔진 반영), 스테이지별 AI(아키타입), 타석 시뮬레이션(삼진·볼넷·땅볼·뜬공·안타·장타·홈런·실책·도루·병살·희생플라이·끝내기·3회말 생략·무승부), 공 궤적·주자 진루 재생(1x/2x/4x/스킵/일시정지), 결과 화면(라인스코어·MVP·보상 내역), 우승/게임오버 화면, 튜토리얼, 설정, 효과음, 모션 줄이기, LocalStorage 자동 저장(버전·손상 처리, 경기 중 새로고침 안전), PWA manifest/아이콘, 1180px 이상 데스크톱 사이드 패널.

## 알려진 한계

- 밸런스는 초기값. 순혈덱 승률(동일 코스트 랜덤 상대 기준)이 65~80%로 편차가 있고 드래곤즈 순혈이 가장 강하다.
- 하네스 봇 2종(그리디/케미 집중)은 풀시즌 성적이 비슷하다(우승 약 5%). 둘 다 "집중 구단 + 고코스트" 성향이라 케미 효과를 분리해 보여주지 못한다. 케미 효과 자체는 동일 코스트 대결(순혈 vs 랜덤)로 검증했다.
- 1스테이지 AI는 `handicap -12%`로 약화한다(동일 1코 풀이라 그대로면 동전 던지기).
- 드래그 앤 드롭 미구현(탭 조작만). 서비스 워커가 없어 오프라인 실행은 지원하지 않는다(홈 화면 추가만 가능).
- 같은 선수 정의가 상대 팀과 내 팀에 동시에 나올 수 있다(AI는 별도 생성기 사용).
- `next dev`가 `AGENTS.md`를 자동 생성한다(Next 16 기본 동작).
