# 로또 번호 뽑기

다섯 가지 방식으로 로또 6/45 번호를 뽑고, 3D 추첨기로 보여주는 사이트입니다. 어떤 방식이든 1등 당첨 확률은 같습니다.

## 실행

Node.js 26 이상이 필요합니다.

```bash
npm install
npm run dev
```

| 명령 | 하는 일 |
|---|---|
| `npm test` | 테스트 |
| `npm run build` | `dist`에 배포용 파일 생성 |
| `npm run update-data` | 당첨번호를 새로 받고 통계와 과거 검증을 다시 계산 (약 1분) |

## 배포

`main`에 올리면 GitHub Actions가 GitHub Pages에 배포합니다. 매주 토요일 오후 9시부터 자정 전까지 30분마다, 그리고 일요일과 월요일 오전 9시쯤(한국 시간)에는 당첨번호도 갱신합니다. GitHub이 예약 작업을 몇 시간 늦게 시작할 수도 있습니다. 저장소의 Settings > Pages에서 Source를 GitHub Actions로 한 번 바꿔야 합니다.

## 출처

- 당첨번호: [동행복권](https://www.dhlottery.co.kr). 받지 못하면 [smok95/lotto](https://github.com/smok95/lotto)를 씁니다.
- 이모지: [토스페이스](https://github.com/toss/tossface). 원본을 고치지 않고 사용했습니다.
- 글꼴: Gothic A1 (SIL Open Font License)

설계는 [docs/superpowers/specs](docs/superpowers/specs), 구현 계획은 [docs/superpowers/plans](docs/superpowers/plans)에 있습니다.
