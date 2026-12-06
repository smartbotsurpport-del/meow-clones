# 고양이 부티크 결제 서버

일반판에서 판매하는 1,000~2,500원 계정 귀속 장식 5종을 처리합니다. 결제창은 PayApp이 제공하고, 구매 기록은 Cloudflare Worker와 D1이 관리합니다. Firebase에서 게임이 사용하는 서비스와 요금제는 그대로 유지할 수 있습니다.

## Windows에서 연결

현재 배포된 Worker 이름은 `meow-clones-pay`입니다. 이 Worker의 **Settings → Variables and Secrets**에 Secret 유형으로 `LINKKEY`(PayApp 연동 KEY), `LINKVAL`(연동 VALUE), `REQUESTKEY`(결제 KEY)를 추가하고 적용하면 일반판 상점이 준비 상태를 확인합니다. 이미 배포된 서버에서는 아래 설치 과정을 생략할 수 있습니다.

1. Node.js 24 LTS와 npm이 있는 PC에서 전체 배포 ZIP을 풉니다. 이 저장소를 사용하는 경우에는 루트에서 바로 진행할 수 있습니다.
2. `payments/setup-payments.cmd`를 실행합니다. Cloudflare 로그인 창이 열리면 서버를 소유할 계정으로 승인합니다. 처음 쓰는 계정은 Cloudflare의 Workers & Pages에서 무료 workers.dev 하위 도메인을 먼저 설정해야 할 수 있습니다.
3. 터미널에 표시되는 비공개 입력란에 PayApp 판매자 관리 **설정 → 연동 정보**의 **연동 KEY**, **연동 VALUE**, **결제 KEY(requestkey)**를 차례로 입력합니다. 값은 Wrangler가 직접 Cloudflare Secrets에 저장합니다.
4. 설치 프로그램이 D1 테이블과 Worker를 배포하고 준비 상태를 확인한 뒤 Firebase Hosting에 결제 주소를 연결합니다. Firebase CLI에 로그인하지 않은 PC에서는 먼저 `npx firebase-tools login`으로 프로젝트 소유 계정을 연결합니다.
5. 일반판에서 이메일 인증 계정으로 로그인하고 **상점 → 고양이 부티크**를 엽니다. 휴대전화 번호 입력란과 가격이 보이면 주문을 시작할 수 있습니다. 사전 테스트에서는 실주문이 차단됩니다.

작업이 중단되면 같은 파일을 다시 실행하세요. 기존 DB와 이미 등록한 비밀값을 재사용합니다. 배포에 사용한 `supporter.js`와 `sw.js`를 다음 릴리스에도 포함하세요. 결제 서버 주소는 공개 설정입니다.

## 주문 처리

서버에서 Firebase ID 토큰으로 이메일 인증 계정을 확인하고 계정·상품당 활성 주문을 하나만 만듭니다. 전화번호는 주문 요청 때 PayApp에 전달하며 D1에 저장하지 않습니다. 주문번호, UID, 상품, 금액, 주문 상태, PayApp 거래번호를 D1에 기록합니다.

결제 후 게임으로 돌아오면 구매 화면이 다시 열립니다. 장식은 서버가 판매자 정보·결제 통보 해시·금액·주문·거래번호를 확인한 뒤 표시합니다. 중복 통보와 지연 통보는 기존 상태를 보존하며 전체 취소 시 해당 상품을 회수합니다. 부분 취소는 확인 상태로 전환하고 추가 구매를 막습니다. [PayApp 결제 통보 명세](https://docs.payapp.kr/dev_center01.html)

주문 확인이 계속되거나 부분 취소가 접수되면 판매자 관리 사이트에서 주문의 `var1`과 거래번호·실제 결제 및 환불 내역을 대조하세요. 구매자가 보낸 화면만으로 주문 상태를 변경하면 안 됩니다. PayApp 요청 결과가 누락된 주문은 동일 계정·상품의 재청구를 막기 위해 자동으로 새로 만들지 않습니다. 고객지원은 smartbotsurpport@gmail.com입니다.

기존 배지 주문은 원래 orders 테이블을 사용합니다. schema.sql을 적용하면 추가 장식용 cosmetic_orders와 통합 조회용 boutique_orders 뷰가 생성됩니다. 기존 주문의 이전이나 삭제가 필요하지 않습니다.
