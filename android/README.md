# 모두의올레 안드로이드 앱 (APK)

배포 주소 **https://moduui-olle.vercel.app** 를 앱 화면으로 띄우는 안드로이드 앱이에요.
서버와 DB(Supabase)는 웹과 똑같은 것을 쓰므로, 웹에서 쓴 "내 기록"이 앱에서도 보여요.

| 항목 | 내용 |
|---|---|
| 앱 이름 | 모두의올레 |
| 패키지 | `kr.moduuiolle.app` |
| 아이콘 | 진한 바다색 바탕, 굽이굽이 이어지는 올레길 끝의 귤색 해, 아래 바다 물결 (`app/src/main/res/drawable/ic_launcher_fg.xml`) |
| 지원 | 안드로이드 8.0 (API 26) 이상 |
| 하는 일 | 배포 주소만 앱 안에서 열고, 전화(`tel:`)·다른 사이트는 휴대폰의 다른 앱으로 열어요. 뒤로 가기, 인터넷이 끊겼을 때 안내 화면 |
| 앱 안의 비밀 | 없음. 키·비밀번호를 앱에 넣지 않아요 (공개용 키는 웹 화면에 이미 있는 것만) |

## 서명 키는 GitHub에 올리지 않아요

- 서명 키 파일과 비밀번호는 `android/keys/` 에만 있고, `.gitignore` 로 막아 두었어요.
  (`*.p12`, `*.jks`, `*.keystore`, `keystore.properties`, `*.apk` 도 함께 막음)
- 이 키를 잃어버리면 같은 앱으로 업데이트할 수 없어요. `android/keys/` 폴더를 USB나 개인 클라우드에 따로 백업해 두세요.

## GitHub에서 자동으로 만들기 (내 컴퓨터에 설치할 것 없음)

`.github/workflows/android.yml` 이 GitHub의 컴퓨터에서 APK를 만들어요.

1. **비밀 값 등록 (한 번만)**: 저장소 → Settings → Secrets and variables → Actions → New repository secret
   - `OLLE_KEYSTORE_B64`: `android/keys/keystore.b64.txt` 의 내용 전체
   - `OLLE_KEYSTORE_PASSWORD`: `android/keys/keystore.properties` 의 `storePassword=` 뒤 값
   - 터미널로 하려면 (값이 화면에 나오지 않음):
     ```powershell
     Get-Content android\keys\keystore.b64.txt -Raw | gh secret set OLLE_KEYSTORE_B64
     ((Get-Content android\keys\keystore.properties | Select-String '^storePassword=').Line -replace '^storePassword=','') | gh secret set OLLE_KEYSTORE_PASSWORD
     ```
   - 비밀 값이 없으면 연습용(debug) 서명으로 만들어져요. 시험 설치는 되지만, 나중에 정식 키로 바꾸면 지우고 다시 설치해야 해요.
2. **만들기**: `android/` 를 고쳐서 main에 올리면 자동으로 시작돼요. 직접 하려면 저장소 → Actions → "안드로이드 앱 만들기" → Run workflow.
3. **받기**: 끝난 실행 화면 아래 Artifacts의 `moduui-olle-apk` (zip 안에 APK).
   Run workflow에서 "Releases에도 올릴까요?"를 켜면 저장소 Releases에서 휴대폰으로 바로 받을 수 있어요.
4. **설치**: 휴대폰에서 APK를 열고 "출처를 알 수 없는 앱 설치"를 허용해요.

## 내 컴퓨터에서 만들려면

Android Studio(JDK·SDK 포함, 수 GB)를 설치하고 `android` 폴더를 열어 Build → Build APK를 누르면 돼요.
서명 정보는 `android/keys/keystore.properties` 에서 읽어요 (`keyAlias=` 줄을 키의 별칭으로 채워야 함).
