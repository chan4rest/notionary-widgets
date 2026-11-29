# NOTIONARY 음악 플레이어 배포

## GitHub Pages

1. 압축을 풀고 `music/`, `supabase/`, `NOTIONARY-DEPLOY.md`를 [notionary-widgets 저장소](https://github.com/chan4rest/notionary-widgets)의 루트에 올립니다. 기존 파일은 그대로 두고 변경사항을 `main`에 커밋합니다.
2. GitHub 저장소의 **Settings → Pages**에서 **Deploy from a branch**, **main**, **/ (root)**를 선택하고 저장합니다. 이미 브랜치 루트에서 배포하고 있다면 그대로 사용합니다.
3. 배포가 완료되면 [플레이어 주소](https://chan4rest.github.io/notionary-widgets/music/)를 엽니다. Notion에서는 이 주소를 `/embed` 블록에 넣고, 펼친 카드와 하단 조작 바를 함께 볼 수 있도록 블록 높이를 약 400px 이상으로 잡습니다.

[GitHub Pages 배포 원본 설정](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Supabase 설정

1. YouTube 기능은 기존 `songs.youtube_url`을 재사용하므로 전용 마이그레이션이 없습니다. 기존 프로젝트에서는 아래 읽기 전용 점검을 먼저 실행하세요. `audio_url`과 `audio_path` 또는 `song-audio`가 빠져 있거나 해당 정책이 없다면 `20261130000100_notionary_audio.sql`을 실행합니다. 이 SQL은 기존 버킷이 있으면 설정을 갱신합니다. 새 프로젝트에서는 두 파일을 번호 순서대로 실행합니다. 기존 프로젝트에 `notionary_move_song`이 없다면 먼저 기존 스키마와 정책을 검토한 뒤 `20261130000000_notionary_music.sql`을 적용합니다.
2. **Authentication → Users**에서 로그인할 이메일 계정을 관리자 권한으로 생성하고 이메일을 확인된 상태로 설정합니다. 위젯은 이미 생성된 계정에만 일회용 코드를 요청합니다. 이 프로젝트도 개인용으로만 쓰고 있다면 공개 회원 가입을 끌 수 있습니다.
3. **Authentication → Email Templates → Magic Link** 본문에 아래 템플릿을 사용합니다. 같은 프로젝트의 다른 앱에서 매직 링크를 사용 중이면 기존 링크를 유지하고 코드 문단만 추가합니다.

   ```html
   <h2>NOTIONARY 로그인</h2>
   <p>일회용 인증 코드 <strong>{{ .Token }}</strong></p>
   ```

4. 기본 이메일 서비스는 프로젝트 팀에 등록된 이메일 주소로만 발송하며 발송량에 제한이 있습니다. 다른 주소로 로그인하려면 프로젝트에 사용자 지정 SMTP를 연결합니다.
5. 앱에서 이메일 코드를 받아 로그인합니다. 오디오 파일과 직접 주소로 곡을 각각 추가한 뒤 재생, 썸네일 업로드와 교체, 순서 변경, 삭제를 확인합니다. 다른 브라우저에서 같은 계정으로 로그인해 변경을 확인합니다. 다른 계정이 있다면 비공개 파일과 곡에 접근할 수 없는지도 확인합니다.

웹 파일에는 브라우저용 Supabase 공개 키만 들어 있습니다. 재생목록 접근은 Supabase가 로그인 사용자별로 제한합니다. 업로드된 썸네일은 공개 주소를 아는 사람이 열 수 있습니다. 로그인 세션은 브라우저에 저장되므로 Notion에서 세션 보관이 제한되는 경우 GitHub Pages 주소를 브라우저 탭에서 열어 사용합니다.

[Supabase 이메일 코드](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [기본 SMTP 제한](https://supabase.com/docs/guides/auth/auth-smtp)

## 재생 동작

- 하단 재생목록 버튼으로 목록을 열고 닫습니다. 하단 ▶로 선택한 곡을 재생·일시정지하거나, 목록에서 곡 옆의 ▶로 해당 곡을 바로 재생합니다.
- 재생 권한이 있는 20MB 이하 MP3·M4A 파일이나, 브라우저에서 직접 재생할 수 있는 HTTPS 오디오 주소를 사용합니다. 비공개 업로드는 재생할 때 유효기간이 한 시간인 임시 주소를 받습니다. 브라우저에서 첫 재생을 막으면 ▶를 한 번 더 누릅니다.
- 위젯에서 우클릭하면 앞뒤가 전환됩니다. 모바일에서는 위젯을 길게 누르고, 키보드에서는 위젯에 포커스를 둔 뒤 **Shift+F10**을 누릅니다. YouTube 영상 자체는 YouTube가 입력을 처리하므로, 뒷면에서 돌아올 때는 영상 테두리나 하단 조작 바를 사용합니다.
- YouTube 곡은 하단 ▶, 목록의 곡별 ▶, 뒷면 YouTube 플레이어에서 시작할 수 있습니다. 앱은 앞뒤 전환, 탭 전환, 창 최소화 때 재생을 일시정지하지 않습니다. 브라우저나 Notion이 페이지를 중단하거나 종료하면 재생도 멈출 수 있습니다.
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

select to_regprocedure('public.notionary_move_song(text,integer)') as reorder_function;
```
