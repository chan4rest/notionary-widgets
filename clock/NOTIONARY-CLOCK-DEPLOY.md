# NOTIONARY 플립 시계 배포

`clock/index.html`은 위젯 진입점, `clock/style.css`는 카드와 반응형 배치, `clock/app.js`는 현지 시각과 플립을 담당합니다. 브라우저에서 세 파일만으로 동작합니다.

1. ZIP을 풀고 `clock/` 폴더를 [notionary-widgets 저장소](https://github.com/chan4rest/notionary-widgets)의 GitHub Pages 게시 경로에 추가합니다. 현재 Pages가 `main` 브랜치의 루트에서 배포된다면 저장소 루트에 추가합니다.
2. 게시 브랜치에 커밋하고 GitHub 배포가 완료되면 [시계 주소](https://chan4rest.github.io/notionary-widgets/clock/)를 열어 현재 시각과 초 플립을 확인합니다.
3. Notion에서 `/embed`를 선택하고 같은 주소를 붙여 넣습니다. 원하는 너비에 맞춰 블록 높이를 조절하면 시계 전체가 비율을 유지하며 들어갑니다. 너비 640px에서는 약 220px 높이부터 시작해 보세요.

[GitHub Pages 게시 경로 확인](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

시계는 밝은 테마와 어두운 테마를 지원하며 페이지 배경을 투명하게 지정합니다. 주소를 브라우저 탭에서 직접 열면 브라우저의 기본 바탕이 보일 수 있습니다. Notion에서는 임베드 블록의 바탕이 표시됩니다.
