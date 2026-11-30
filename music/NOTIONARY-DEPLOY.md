# NOTIONARY 음악 플레이어 배포

## GitHub Pages

1. 압축을 풀고 `music/`, `supabase/`, `NOTIONARY-DEPLOY.md`를 [notionary-widgets 저장소](https://github.com/chan4rest/notionary-widgets)의 루트에 올립니다. 기존 파일은 그대로 두고 변경사항을 `main`에 커밋합니다.
2. GitHub 저장소의 **Settings → Pages**에서 **Deploy from a branch**, **main**, **/ (root)**를 선택하고 저장합니다. 이미 브랜치 루트에서 배포하고 있다면 그대로 사용합니다.
3. 배포가 완료되면 [플레이어 주소](https://chan4rest.github.io/notionary-widgets/music/)를 엽니다. Notion에서는 이 주소를 `/embed` 블록에 넣고, 펼친 카드와 하단 조작 바를 함께 볼 수 있도록 블록 높이를 약 400px 이상으로 잡습니다.

[GitHub Pages 배포 원본 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Supabase 설정

1. 새 프로젝트에서는 `supabase/migrations/`의 SQL 세 파일을 번호 순서대로 실행합니다. 기존 프로젝트에서는 아래 읽기 전용 점검을 참고하세요. `audio_url`과 `audio_path` 또는 `song-audio`가 빠져 있거나 해당 정책이 없다면 `20261130000100_notionary_audio.sql`을 적용합니다. 목록 편집 기능으로 업데이트할 때는 `20261130000200_notionary_reorder.sql`을 실행합니다.
2. Supabase **Edge Functions**에서 **Deploy a new function → Via Editor**를 선택합니다. 함수 이름을 `notionary-login`으로 지정하고 `supabase/functions/notionary-login/index.ts` 내용을 넣어 배포합니다. 함수 상세에서 **JWT verification**을 끕니다. 이 함수는 로그인하기 전에 호출되며, 비밀번호는 Supabase Auth가 확인합니다.
3. **Edge Functions → Secrets**에 `NOTIONARY_LOGIN_ID`와 `NOTIONARY_LOGIN_EMAIL`을 각각 추가합니다. 전자는 위젯에서 입력할 아이디이고, 후자는 **기존 재생목록이 연결된 Supabase Auth 사용자 이메일**입니다. 이메일과 비밀번호를 GitHub 파일에 넣을 필요가 없습니다. 함수는 GitHub Pages의 `https://chan4rest.github.io`에서 호출할 수 있게 설정되어 있습니다. 도메인을 바꾸면 함수의 `siteOrigin`도 바꿉니다.
4. 기존 사용자에게 비밀번호가 있으면 해당 비밀번호로 로그인합니다. 이메일 코드로만 쓰던 사용자라면 처음 한 번 비밀번호를 설정합니다. **Authentication → URL Configuration**에서 기존 프로젝트 구성을 확인하고, 비밀번호 복구 링크가 배포한 위젯 주소 `https://chan4rest.github.io/notionary-widgets/music/`로 돌아오도록 설정합니다. 대시보드에서 보내는 복구 링크는 Site URL을 사용하므로, 이 프로젝트를 다른 앱과 공유한다면 Site URL을 변경하기 전에 해당 앱의 영향을 확인합니다. **Authentication → Users**에서 기존 사용자를 선택해 비밀번호 재설정 메일을 발송한 뒤, 링크를 열어 **새 비밀번호 설정**을 완료합니다.
5. 별도 브라우저에서 새 아이디와 비밀번호로 로그인하고 기존 재생목록이 보이는지 확인합니다. 같은 Supabase 사용자를 연결하면 기존 곡과 업로드한 파일 접근 권한이 유지됩니다.

웹 파일에는 브라우저용 Supabase 공개 키만 들어 있습니다. 재생목록 접근은 Supabase가 로그인 사용자별로 제한합니다. 업로드된 썸네일은 공개 주소를 아는 사람이 열 수 있습니다. 로그인 세션은 브라우저에 저장되므로 Notion에서 세션 보관이 제한되는 경우 GitHub Pages 주소를 브라우저 탭에서 열어 사용합니다.

[Supabase 함수 배포](https://supabase.com/docs/guides/functions/quickstart-dashboard) · [함수 환경 변수](https://supabase.com/docs/guides/functions/secrets) · [비밀번호 로그인 및 재설정](https://supabase.com/docs/guides/auth/passwords)

## 재생 동작

- 목록의 **편집**을 누르면 곡의 점 손잡이를 끌어 순서를 바꾸거나, 연필과 ×로 곡을 수정·삭제할 수 있습니다. 키보드에서는 손잡이에 포커스를 두고 위·아래 화살표를 사용합니다. 순서는 놓는 즉시 저장됩니다. 이전 버전에서 업데이트했다면 Supabase SQL Editor에서 `20261130000200_notionary_reorder.sql`을 한 번 실행하세요.

- 하단 재생목록 버튼으로 목록을 열고 닫습니다. 목록에서 곡을 누르면 앞면으로 돌아오며 바로 재생됩니다. 하단 ▶로 현재 곡을 재생하거나 일시정지할 수 있습니다.
- 재생 권한이 있는 20MB 이하 MP3·M4A 파일이나, 브라우저에서 직접 재생할 수 있는 HTTPS 오디오 주소를 사용합니다. 비공개 업로드는 재생할 때 유효기간이 한 시간인 임시 주소를 받습니다. 브라우저에서 첫 재생을 막으면 ▶를 한 번 더 누릅니다.
- 위젯에서 우클릭하면 앞뒤가 전환됩니다. 모바일에서는 위젯을 길게 누르고, 키보드에서는 위젯에 포커스를 둔 뒤 **Shift+F10**을 누릅니다. YouTube 영상 자체는 YouTube가 입력을 처리하므로, 뒷면에서 돌아올 때는 영상 테두리나 하단 조작 바를 사용합니다.
- YouTube 곡은 하단 ▶, 목록에서 곡 선택, 뒷면 YouTube 플레이어에서 시작할 수 있습니다. 앱은 앞뒤 전환, 탭 전환, 창 최소화 때 재생을 일시정지하지 않습니다. 브라우저나 Notion이 페이지를 중단하거나 종료하면 재생도 멈출 수 있습니다.
- 기존 YouTube 링크가 담긴 곡도 재생목록에서 바로 선택할 수 있습니다. 기존 행에 업로드나 직접 오디오 주소도 있으면 현재 오디오를 우선 유지합니다. **수정 → 재생 방식**에서 전환할 수 있습니다.
- 셔플을 켜면 곡이 끝날 때 다음 곡을 무작위로 선택합니다. 반복을 켜면 현재 곡의 끝에서 다시 재생을 시도합니다. 재생 제한이 있는 영상은 **YouTube에서 열기**를 사용할 수 있습니다. 브라우저가 위젯의 ▶ 재생을 막으면 공식 플레이어 안의 재생 버튼을 누릅니다.

[YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference) · [YouTube 임베드 요구사항](https://developers.google.com/youtube/terms/required-minimum-functionality) · [YouTube 개발자 정책](https://developers.google.com/youtube/terms/developer-policies)

## 기존 Supabase 읽기 전용 점검

```sql
select column_name, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'songs'
  and column_name in ('youtube_url', 'audio_url', 'audio_path');

select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('song-thumbnails', 'song-audio');

select policyname from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and policyname in ('notionary_audio_owner', 'notionary_audio_owner_limit');

select to_regprocedure('public.notionary_reorder_song(text,text,boolean)') as reorder_function;
```
