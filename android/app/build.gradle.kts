import java.util.Properties

plugins {
    id("com.android.application")
}

// 서명 정보는 코드에 쓰지 않는다.
// 1) GitHub 자동 빌드: 비밀 값(Secrets)이 환경 변수로 들어온다.
// 2) 내 컴퓨터: android/keys/keystore.properties (GitHub에 올리지 않음)
val keyProps = Properties().apply {
    val f = rootProject.file("keys/keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun secret(env: String, prop: String): String? =
    System.getenv(env)?.takeIf { it.isNotBlank() } ?: keyProps.getProperty(prop)

val storePath = secret("OLLE_KEYSTORE_PATH", "storeFile")
val hasKey = storePath != null && file(storePath).exists()

android {
    namespace = "kr.moduuiolle.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "kr.moduuiolle.app"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "1.0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }

    signingConfigs {
        if (hasKey) {
            create("release") {
                storeFile = file(storePath!!)
                storeType = "pkcs12"
                storePassword = secret("OLLE_KEYSTORE_PASSWORD", "storePassword")
                keyAlias = secret("OLLE_KEY_ALIAS", "keyAlias")
                keyPassword = secret("OLLE_KEYSTORE_PASSWORD", "storePassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (hasKey) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
