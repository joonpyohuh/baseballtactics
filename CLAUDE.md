# CLAUDE.md: 야구 오토배틀러 개발 하네스

이 프로젝트는 **야구 + 롤토체스(오토배틀러)** 게임이다.
플레이어는 상점에서 선수 카드를 사고, 라인업·수비 위치·투수 로테이션을 짜고, 경기는 시뮬레이션으로 자동 진행된다.

이 문서는 에이전트(Claude Code)가 게임을 **코드만이 아니라 상태·데이터·실행 결과로 읽고 조작하고 검증**할 수 있게 하는 규칙이다.
목표는 "수정 → 실행 → 평가"의 한 바퀴를 **재컴파일 없이 수 초 안에** 끝내는 것이다.

> 현재 기술 스택이 정해지지 않았다면 아래의 기본값을 따른다. 스택이 바뀌면 이 문서의 경로와 명령어만 바꾸고 원칙은 유지한다.
> 기본값: TypeScript 모노레포, `packages/sim`(순수 로직), `packages/client`(렌더러), `tools/`(CLI 하네스)

---

## 0. 절대 규칙 (어기면 하네스가 무너진다)

1. **시뮬레이션 코드는 렌더링·사운드·DOM·엔진 API를 import하지 않는다.** `packages/sim`은 Node에서 단독 실행되어야 한다.
2. **모든 난수는 `Rng` 하나를 거친다.** `Math.random()`, `Date.now()`, 시스템 시간, 객체 순회 순서에 의존하는 로직은 금지.
3. **게임 상태 변경은 오직 Command를 통해서만 일어난다.** 상태 객체를 직접 수정하는 함수 호출 금지.
4. **밸런스 수치는 코드에 하드코딩하지 않는다.** 전부 `data/`의 JSON에 둔다.
5. **저장 → 불러오기 → 같은 Command 재생 = 완전히 같은 결과**여야 한다. 이것이 깨지면 다른 작업보다 먼저 고친다.
6. 변경 후에는 반드시 아래 **5. 검증 루프**를 돌리고 결과를 숫자/텍스트로 보고한다. "아마 될 것"으로 끝내지 않는다.

---

## 1. 결정론: 시드 고정과 상태 재현

- 게임 시작 시 `masterSeed` 하나로 `Rng`를 만든다.
- 시스템별로 스트림을 나눈다: `rng.stream("shop")`, `rng.stream("match")`, `rng.stream("draft")`.
  상점 리롤 횟수가 바뀌어도 경기 결과 난수가 밀리지 않게 하기 위함이다. 각 스트림은 `masterSeed + 이름`으로 결정적으로 파생된다.
- 경기 시뮬레이션은 `(homeLineup, awayLineup, matchSeed, dataVersion)`만으로 결과가 완전히 결정된다.
- 반복 순서가 결과에 영향을 주는 곳(시너지 계산, 타겟 선정 등)은 항상 `id` 기준 정렬 후 처리한다.
- 부동소수 누적 오차가 결과를 바꿀 수 있는 계산(타구 궤적, 확률 누적)은 정수 또는 고정 소수점(예: 1/1000 단위)으로 처리한다.

**확인 방법:** `pnpm harness determinism --seed 42 --runs 20` → 20회 모두 같은 최종 상태 해시가 나와야 한다.

---

## 2. 상태 모델: 단일 Thing 타입

수백 개의 클래스와 상속 대신, 게임의 모든 대상은 **하나의 `Thing` 타입**이다.

```ts
type ThingKind =
  | "Player"        // 선수 카드 (타자/투수/야수)
  | "Item"          // 장비 (배트, 글러브, 스파이크 등)
  | "Augment"       // 증강/전략 카드
  | "Manager"       // 게임 전체 상태 (턴, 라운드, 페이즈)
  | "Owner";        // 각 유저(구단주): 골드, 체력, 레벨, 연승/연패

interface Thing {
  id: number;             // 생성 순서대로 증가, 재사용 금지
  kind: ThingKind;
  defId: string;          // data/의 정의 키 (예: "player.slugger_kim")
  ownerId: number | null;
  zone: "shop" | "bench" | "lineup" | "rotation" | "bullpen" | "pool" | "none";
  slot: number;           // 타순 1~9, 수비 위치 코드, 벤치 칸 번호 등
  star: 1 | 2 | 3;        // 합성 등급
  stats: Record<string, number>;   // 현재 수치 (기본값 + 아이템 + 시너지)
  tags: string[];          // 시너지 키 (구단, 포지션, 스타일)
  itemIds: number[];
  isAlive: boolean;        // 판매/합성으로 소멸하면 false
}

interface GameState {
  version: number;
  dataVersion: string;
  masterSeed: number;
  rngCursor: Record<string, number>;   // 스트림별 호출 횟수
  things: Thing[];                      // 게임 전체 = Thing의 목록
}
```

- 저장 = `JSON.stringify(state)`, 불러오기 = 그 역순. 별도 직렬화 경로를 만들지 않는다.
- 새 기능을 추가할 때 새 클래스를 만들기 전에 **기존 `Thing`의 `kind`/`tags`/`stats`로 표현 가능한지** 먼저 확인한다.
- 라운드, 페이즈(준비/경기/결과), 턴 수 같은 전역 상태는 `kind: "Manager"`인 Thing의 `stats`에 둔다.

---

## 3. Command 패턴: 모든 변경은 기록 가능한 명령으로

```ts
type Command =
  | { t: "Buy";        owner: number; shopSlot: number }
  | { t: "Sell";       owner: number; thing: number }
  | { t: "Reroll";     owner: number }
  | { t: "LevelUp";    owner: number }
  | { t: "Place";      owner: number; thing: number; zone: Zone; slot: number }
  | { t: "EquipItem";  owner: number; item: number; target: number }
  | { t: "LockShop";   owner: number }
  | { t: "EndPlanning";owner: number }
  // 개발/디버그 전용 (빌드 플래그로 차단)
  | { t: "DevSpawn";   owner: number; defId: string; zone: Zone; slot: number }
  | { t: "DevSetStat"; thing: number; stat: string; value: number }
  | { t: "DevSetGold"; owner: number; value: number };

function apply(state: GameState, cmd: Command): { state: GameState; events: GameEvent[]; error?: string };
```

- `apply`는 순수 함수다. 유효하지 않은 명령은 상태를 바꾸지 않고 `error`를 반환한다.
- 한 판의 기록 = `시작 상태(또는 seed) + Command[]`. 파일 형식: `replays/*.replay.json`.
- 버그 제보는 항상 리플레이 파일로 남긴다. 사람이 다시 플레이해서 재현하지 않는다.
- 에이전트는 텍스트 편집기로 Command 목록을 직접 써서 실행 중인 게임이나 CLI에 넣을 수 있다 (6. 도구 참고).

### 경기(매치) 시뮬레이션 출력

경기는 Command가 아니라 **이벤트 로그**를 만든다. 렌더러는 이 로그만 보고 화면을 그린다.

```ts
type MatchEvent =
  | { t: "Pitch";   inning: number; half: "top"|"bot"; pitcher: number; batter: number; pitchType: string; result: "ball"|"strike"|"foul"|"inPlay" }
  | { t: "BattedBall"; batter: number; kind: "ground"|"line"|"fly"|"popup"; direction: number; quality: number }
  | { t: "Play";    outcome: "1B"|"2B"|"3B"|"HR"|"OUT"|"DP"|"E"|"BB"|"K"; fielders: number[]; runsScored: number }
  | { t: "TraitProc"; trait: string; source: number; effect: string }
  | { t: "Substitution"; out: number; in: number }
  | { t: "MatchEnd"; score: [number, number]; damageToLoser: number };
```

---

## 4. 데이터는 코드 밖에

```
data/
  players.json      선수 정의: 비용, 포지션, 기본 능력치(contact/power/eye/speed/arm/fielding/stamina/구종)
  traits.json       시너지: 태그, 단계별 필요 인원, 효과
  items.json        아이템 조합식과 효과
  augments.json     증강 카드
  economy.json      라운드별 골드, 이자 규칙, 레벨업 비용, 상점 확률표(레벨 × 비용)
  match.json        타석 확률 모델 계수, 피로도, 교체 규칙
  rounds.json       라운드 구성 (PvP, 크립/이벤트 라운드)
```

- 수치를 바꿀 때 코드를 고치지 않는다. JSON만 바꾸고 하네스를 다시 돌린다.
- 클라이언트와 CLI는 `data/` 변경을 감지해 **핫 리로드**한다.
- 모든 데이터는 `data/schema/*.ts`(zod 등)로 검증한다. 검증 실패 시 게임이 아니라 로더가 명확한 에러 메시지를 낸다.
- `dataVersion` = data 폴더 내용 해시. 리플레이는 자신이 만들어진 `dataVersion`을 기록한다.

---

## 5. 검증 루프 (에이전트의 기본 작업 순서)

모든 변경은 다음 순서를 따른다.

1. **재현:** 관련 리플레이나 시드를 찾거나 만든다. 없으면 `DevSpawn` 명령으로 최소 상황을 구성해 `replays/repro/`에 저장한다.
2. **기준선 기록:** 변경 전 결과를 텍스트로 저장한다 (`pnpm harness run ... > .harness/before.txt`).
3. **최소 변경:** 목표에 필요한 가장 작은 변경만 한다. 데이터로 해결되면 코드를 건드리지 않는다.
4. **재실행 + 비교:** 같은 입력으로 다시 돌리고 `before`와 비교한다.
5. **회귀 확인:** `pnpm harness golden`, `pnpm harness determinism`을 통과해야 한다.
6. **보고:** 무엇을 바꿨는지, 숫자가 어떻게 변했는지(승률, 득점, 프레임 시간 등)를 표로 보고한다.

변경 유형별 평가 기준:

| 변경 유형 | 평가 도구 | 통과 기준 |
|---|---|---|
| 로직/버그 | 리플레이 재생 + 단위 테스트 | 재현 케이스 수정, golden 통과 |
| 밸런스 | 배치 시뮬레이션 | 목표 승률/분포 범위 안 |
| 경제 | 경제 시뮬레이션 | 라운드별 평균 골드·레벨 곡선이 목표 범위 안 |
| UI/시각 | 스크린샷 + 이미지 diff | 의도한 영역만 변경, 나머지 유사도 ≥ 99% |
| 성능 | 텍스트 프로파일 | 기준 대비 회귀 없음 |

---

## 6. 하네스 CLI (`tools/harness`)

모두 엔진/브라우저 없이 Node에서 돈다. 출력은 **사람보다 에이전트가 읽기 쉬운 텍스트/JSON**을 기본으로 한다.

```bash
# 한 경기를 돌려 박스스코어와 이벤트 로그 요약 출력
pnpm harness match --home fixtures/lineup_a.json --away fixtures/lineup_b.json --seed 42

# 리플레이 재생 → 최종 상태 해시 + 상태 덤프
pnpm harness replay replays/repro/bug_123.replay.json --dump

# Command를 텍스트로 넣어 실행 (실행 중 클라이언트에도 같은 형식으로 전송 가능)
pnpm harness exec --state saves/round5.json --commands cmds.jsonl

# 결정론 검사
pnpm harness determinism --seed 42 --runs 20

# 밸런스: 조합 A vs B를 N회 → 승률, 평균 득점, 95% 신뢰구간
pnpm harness balance --a comps/power_hitters.json --b comps/small_ball.json -n 2000

# 메타 탐색: 봇 8명이 전체 게임을 N판 → 시너지별 평균 등수, 선수별 채택률/승률
pnpm harness tournament --bots greedy,trait_focus,econ -n 500

# 경제 곡선: 라운드별 골드/레벨/체력 분포
pnpm harness economy -n 1000

# golden 리플레이 전부 재생, 기록된 해시와 비교
pnpm harness golden [--update]

# 텍스트 프로파일
pnpm harness profile --scenario late_game_8p
```

### 상태 덤프는 텍스트로

`--dump`는 이런 형식으로 출력한다. 에이전트는 스크린샷보다 이걸 먼저 본다.

```
[Round 4-2 | Planning] Owner#1 HP 72  Gold 34  Lv 6  Streak W3
LINEUP
  1. CF  #12 Speedster Park ★2  [Leadoff, Seoul]  CON 62 POW 38 SPD 91
  2. SS  #31 Glove Lee     ★1  [Defense]         CON 55 POW 30 FLD 88
  ...
ROTATION  SP #8 Ace Choi ★2 (STA 100/100)
TRAITS    Seoul 3/4 (+10% contact) · Slugger 2/2 · Defense 1/2 (inactive)
BENCH     #40 #41 _ _ _ _ _ _
SHOP      [Kim(3g)] [Han(1g)] [Jung(2g)] [Lim(4g)] [Oh(1g)]  locked=no
```

### 박스스코어

```
          1 2 3 4 5 6 7 8 9   R  H  E
Owner#1   0 1 0 2 0 0 1 0 0   4  9  0
Owner#3   0 0 0 0 3 0 0 0 0   3  7  1
Traits procced: Seoul×12, Slugger×3 (HR), Clutch×1
```

---

## 7. 시뮬레이션과 렌더러 분리 (블랙박스 아키텍처)

```
packages/sim       순수 로직. 입력: GameState + Command / Lineup×2 + seed. 출력: 새 상태 + 이벤트.
packages/client    렌더러/UI. sim이 낸 상태와 이벤트만 해석해 그린다. 결과를 바꾸지 않는다.
packages/net       (나중에) 멀티플레이. Command만 주고받는다.
tools/harness      CLI, 봇, 배치 실행, 프로파일러.
data/              정적 데이터.
replays/           golden/, repro/, samples/
```

- 클라이언트의 애니메이션(투구 모션, 타구 궤적, 주루)은 `MatchEvent`를 재생하는 것일 뿐이다. 애니메이션 길이가 결과에 영향을 주면 안 된다.
- Command가 로컬 입력이든, 서버든, LLM 봇이든 sim 입장에서는 같다. 그래서 멀티플레이 전환과 봇 대전이 쉬워진다.
- sim의 테스트는 표준 테스트 러너(vitest)로만 한다. 브라우저를 띄우지 않는다.

---

## 8. 시각 변경 평가: 스크린샷 말고 이미지 차이

- 클라이언트는 개발 빌드에서 **레이어 토글**을 지원한다: `?layers=ui`, `?layers=field`, `?layers=field,units` 등.
  UI만 고칠 때는 필드/선수 레이어를 끄고 찍어서 잡음을 줄인다.
- 캡처: `pnpm harness shot --state saves/x.json --layers ui --out .harness/after.png` (Playwright 헤드리스).
- 비교: `odiff .harness/before.png .harness/after.png .harness/diff.png` → 유사도 % 를 기준값으로 쓴다.
- 목표 이미지(시안)가 있으면 `target.png`와의 유사도를 높이는 방향으로 반복한다.
- 변경 대상 영역은 잘라서(crop) 비교한다. 화면 전체를 모델에 넘기지 않는다.

---

## 9. 성능 평가: 텍스트 프로파일

- 오토배틀러의 병목 후보: 8인 동시 경기 시뮬레이션, 시너지 재계산, 상점 확률 추첨, 이벤트 재생 시 렌더링.
- `pnpm harness profile`은 시나리오를 돌리고 **상위 함수별 self/total 시간, 호출 수**를 텍스트로 출력한다 (Node: `--cpu-prof` 결과를 텍스트로 요약. 네이티브가 필요하면 `samply`).
- 성능 기준 (초기값, 조정 가능):
  - 한 경기(9이닝) 시뮬레이션: 5ms 이하
  - 8인 라운드 전체: 50ms 이하
  - `balance -n 2000`: 15초 이하
- 성능 수정은 프로파일 결과의 before/after 수치를 함께 보고한다.

---

## 10. 테스트와 golden 리플레이

- `replays/golden/`에는 대표 시나리오 리플레이와 최종 상태 해시를 둔다.
  예: 기본 한 판, 3성 합성, 아이템 조합, 연장전, 끝내기 홈런, 시너지 최대 단계, 체력 0 탈락.
- 의도한 규칙/데이터 변경으로 해시가 바뀌면 `--update`로 갱신하고, **왜 바뀌었는지** 커밋 메시지에 적는다.
- 의도하지 않은 해시 변경은 버그로 취급한다.

---

## 11. 봇

밸런스 검증용 봇은 `tools/harness/bots/`에 둔다. 사람 대신 Command를 생성할 뿐이다.

- `random`: 무작위 유효 명령
- `greedy`: 현재 전력 점수를 가장 많이 올리는 구매/배치
- `trait_focus`: 특정 시너지를 고정 목표로
- `econ`: 이자 극대화 후 후반 리롤

봇끼리의 토너먼트 결과가 한 조합/선수로 쏠리면(채택률 > 40% 또는 평균 등수 < 2.5) 밸런스 이슈로 보고한다.

---

## 12. 작업할 때 하지 말 것

- 하네스 없이 "브라우저 열어서 직접 해보세요"로 검증을 끝내지 않는다.
- 밸런스 문제를 코드 분기(`if (defId === ...)`)로 해결하지 않는다. 데이터나 일반 규칙으로 표현한다.
- 렌더러에서 결과를 계산하거나 보정하지 않는다.
- 한 번에 여러 시스템을 고치지 않는다. 한 변경 → 한 번의 검증 루프.
- 리플레이 없이 버그를 "고쳤다"고 하지 않는다.

---

## 13. 규모에 맞게 도입하기

처음부터 전부 만들 필요는 없다. 다음 순서로 쌓는다.

1. **1단계 (첫 코드부터):** 시드 Rng, 단일 Thing, Command, 저장/불러오기, `data/` 분리, sim/client 분리
2. **2단계 (경기가 돌아가기 시작하면):** `match`/`replay`/`determinism`/`golden` CLI, 텍스트 덤프, 박스스코어
3. **3단계 (콘텐츠가 늘어나면):** 봇, `balance`/`tournament`/`economy`
4. **4단계 (UI 다듬기·최적화 시기):** 레이어 토글 스크린샷, odiff, 텍스트 프로파일

1단계는 나중에 붙이기 가장 어렵다. 그래서 첫 커밋부터 지킨다.
