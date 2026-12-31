# BMW Signal Diagnostics 0.3.0

BMW iDrive 7 MGU용 독립 진단 앱입니다. 헤드유닛에서 직접 실행하고 순정 계기판 표시는 변경하지 않습니다. 앱은 영어 UI를 사용합니다. 이 저장소는 소스 배포용이며 실차 검증 전입니다. 화면 예시는 테스트 데이터입니다.

![Home](screenshots/home.png)

## ACC 시간 간격 자동 기록

앱이 실행되는 동안 모든 화면에서 측정합니다. **ACC → Time gap / Auto log**에서 각 단계의 중앙값과 기록 수를 확인합니다. 차속 30 km/h 이상에서 ACC가 활성화되고 동일한 앞차와 수신 출처, 설정 단계가 유지되는 5초 구간을 사용합니다. 구간 내 속도 차이는 최대 3 km/h, 거리 차이는 최대 1.5 m입니다.

시간 간격(초)은 앞차 거리(m) × 3.6 ÷ 자차 속도(km/h)로 계산합니다. 각 단계의 최근 60개 구간을 앱 데이터 폴더의 acc-gap.json에 저장합니다. 정차 후 Export QR로 측정 시각(UTC), 차속, 거리, 시간 간격, 수신 출처를 내보낼 수 있습니다. 측정값은 계기판 표시 보정용입니다.

## 설치와 확인

1. MGU Store에 공개 저장소 https://github.com/vitamin663-sys/bmw_signal_diagnostics 를 추가합니다. 저장소에 BMW SDK나 설치용 바이너리가 포함되지 않습니다.
2. 앱 ID는 `signal_diag`입니다. Store에서 헤드유닛의 SDK와 인터페이스 목록으로 빌드합니다. 별도 MSA 앱과 Cluster Theme는 필요하지 않습니다.
3. 정차한 상태에서 실행합니다. 운전 중에는 화면 조작이나 촬영을 하지 마세요. 진단 화면은 마지막으로 관측한 신호를 표시하며 순정 경고나 운전자 보조 상태 확인용이 아닙니다.
4. **Sources**에서 연결 여부를 확인합니다. **All fields**는 항목별 추가 신호와 마지막 수신 시각을 보여 줍니다. 빈 값은 미수신이거나 해석 불가입니다. 수신 시각이 오래된 값은 현재 상태를 보장하지 않습니다.

| 화면 | 기록 항목 |
|---|---|
| [ACC](screenshots/acc.png) | 일반 크루즈 / ACC / LIM, 활성·대기·운전자 개입, 설정 속도, 1~4단계 차간거리, 앞차 심벌, 위험 경고, 측정 거리(m), 출발 추정 |
| [LIM](screenshots/lim.png) | 제한속도와 작동 상태, 보조·경고 신호 |
| [DSC](screenshots/compare.png) | 정상 / TRACTION 또는 MDM / DSC OFF 수동 비교, 원시 후보값 |
| [MSA](screenshots/msa.png) | 버튼, 지원 여부, 설정, ECO 강제 설정, 차량 상태, RPM·속도·변속 단계, 정지 추정 |
| [SETUP](screenshots/setup.png) | 주행 모드, 엔진·변속기·댐퍼·스티어링 개별값, 기어 프로그램 |
| [LIGHT](screenshots/light.png) | 방향지시등, 램프 점멸, 비상등, 전조등 후보 |
| [BRAKE](screenshots/brake.png) | 전자식 주차 브레이크, 오토홀드 |
| [TEMP](screenshots/temp.png) | 엔진오일·냉각수·변속기 오일·흡기 온도(°C) |

설정 속도는 차량 표시 신호 단위입니다. 설정 가능한 최고 속도나 앞차와의 실제 거리를 뜻하지 않습니다. 앞차 애니메이션은 출발로 간주하지 않습니다. MSA의 공회전 3초 이상은 관찰 결과이며 정지 금지 원인 확인이 아닙니다. 일부 차량은 변속기 오일 온도를 고정값으로 전송합니다.

## Individual 설정 확인

FES가 빈 값일 때를 위해 Efficiencytainment, MDrive, 차체 관련 인터페이스 등에서 실제 헤드유닛 카탈로그에 선언된 필드를 추가로 탐색합니다. 설정값이 숫자라면 해당 차의 열거형 이름을 확인합니다. COMFORT, SPORT, SPORT PLUS 등으로 해석되지 않는 값은 All fields와 QR에서 원본을 확인하세요. 서로 다른 설정이 함께 들어오면 Check raw로 표시합니다. 모드 이름만 보고 개별값을 만들지 않습니다. 개별 설정 하나씩 바꾼 뒤 A/B/C로 비교하면 어떤 신호가 바뀌었는지 확인할 수 있습니다.

## 앞차 거리와 출발

차량 GapVehicleAhead의 DataFrontVehicle 세부 거리값을 우선합니다. 보조 경로로 별도 [Redline Lead Helper](https://github.com/jaimeen77-cmyk/apps/tree/main/native/redline-lead)의 로컬 소켓을 읽습니다. 이 앱은 Helper를 설치하거나 권한을 변경하지 않습니다. 차량이 직접 신호를 제공하지 않으면 Helper가 설치되어 동작해야 합니다. 연결이 없으면 나머지 진단 기능은 계속 사용할 수 있습니다. 거리 단위가 불확실한 gap 값은 원본으로 보관합니다.

[Redline의 거리 판독](https://github.com/jaimeen77-cmyk/apps/blob/main/apps/cluster_redline/lead-vehicle.js) 및 [출발 판정](https://github.com/jaimeen77-cmyk/apps/blob/main/apps/cluster_redline/lead-departure.js)을 참고했습니다. D단 정차 상태에서 20m 이내 같은 대상이 1초 이상 감지되고 간격이 최솟값보다 1.5m 이상 벌어진 상태가 0.3초 이상 이어지면 MOVED / EST.를 3초간 표시하고 기록합니다. 대상 변경이나 신호 유실 자체는 출발로 처리하지 않습니다. 이 결과는 진단용 추정이며 운전 지시가 아닙니다.

![Departure](screenshots/departure.png)

## 비교와 기록

**Compare DSC states** 또는 각 그룹의 **Compare A / B / C**를 선택합니다. 순정 계기판에서 확인한 상태와 맞는 열을 누르면 해당 시점의 마지막 수신값을 보관합니다. 같은 열을 다시 누르면 교체합니다. 버튼은 상태 이름표이며 차량에 명령을 보내지 않습니다. 차이가 있는 행은 밝게 표시됩니다. **Capture**는 현재 그룹에서 빈 열을 순서대로 채우고 모두 찬 경우 가장 오래된 열을 교체합니다.

![Comparison](screenshots/compare.png)

**History**는 최근 800건을 최신순으로 표시합니다. 같은 값의 반복 수신은 기록하지 않으며 속도와 RPM의 연속 양수 변화는 각각 초당 한 번으로 제한합니다. 화면을 열면 목록이 고정되고 다시 누르면 갱신됩니다. 앱 종료 시 기록은 사라집니다.

![History](screenshots/history.png)

## QR 전달

**Export QR**을 열면 비교값, 최신값, 신호 목록과 변경 이력을 고정합니다. 같은 Export 번호의 모든 페이지를 **Next code**로 넘겨 한 장씩 촬영해 전달합니다. 중간에 **New export**를 누르면 내용이 갱신됩니다. 최대 60코드이며 생략한 줄 수를 표시합니다. QR은 암호화되지 않았고 차량의 주행 상태와 기록 시각을 포함합니다. 앱이 네트워크로 업로드하지 않습니다.

![QR](screenshots/qr.png)

사진에서 직접 복원하려면 Pillow와 zxing-cpp를 설치하고 아래 도구를 사용합니다.

```sh
python3 -I tools/read_log_qr.py photos -o signals.txt
```

## 신호 탐색과 제한

빌드 시 `/etc/oap/someip/someip-interfaces.json` 또는 `MGU_SOMEIP_CATALOG`에서 사용 가능한 알림과 조회 필드를 확인합니다. DSC, 앞차 출발, 조명, MSA, 개별 설정 관련 필드와 중첩 멤버 이름을 검사하고 SETUP 40개, 나머지 그룹당 12개, 총 88개까지 선택합니다. 대상 신호가 노출되지 않으면 표시할 수 없습니다. 후보 이름과 테스트 자료는 실제 차량의 인터페이스를 보장하지 않습니다.

수신은 읽기와 구독으로 제한합니다. IAT만 주행 준비 상태에서 엔진 주소 0x12의 고정된 읽기 요청 0x22 F40F를 사용합니다. 차량 설정 쓰기, 고장 삭제, 임의 요청 입력 기능은 없습니다.

## 개발 검증

Node.js와 Python 3 환경에서 실행합니다. 테스트는 차량에 연결하지 않습니다. bench.py는 임시 복사본과 모의 SDK로 패키징 및 화면 진입을 확인하고 결과물을 폐기합니다.

```sh
python3 test/catalog.py
node test/test.js
python3 test/bench.py
```

## 출처

- [Cluster Theme](https://github.com/vitamin663-sys/cluster_theme)와 [Neskuchno](https://github.com/sargsyanvlad/neskuchno)의 QR 및 디코더, [MGU 앱 키트](https://github.com/cauliflowermossgrape/idrive7-apps) 기반입니다.
- [MSA Check](https://github.com/jaimeen77-cmyk/apps/blob/main/apps/msa_check/values.js)와 [Redline](https://github.com/cauliflowermossgrape/idrive7-apps/blob/main/apps/redline/hud-signals.js)의 신호 정의를 참고했습니다.
- 라이선스는 LICENSE, kit/LICENSE, licenses/를 참조하세요.
