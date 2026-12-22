import java.io.File
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
}

// Release signing stays outside the project and outside version control. Credentials come from environment
// variables (UNIVER_KEYSTORE_FILE, UNIVER_KEYSTORE_PASSWORD, UNIVER_KEY_ALIAS, UNIVER_KEY_PASSWORD) or from a
// properties file outside the repository: UNIVER_KEYSTORE_PROPERTIES or ~/.univer-keys/keystore.properties
// (storeFile, storePassword, keyAlias, keyPassword). Without them the release build is produced unsigned.
fun releaseSigningProperties(): Properties? {
    val envNames = listOf(
        "storeFile" to "UNIVER_KEYSTORE_FILE",
        "storePassword" to "UNIVER_KEYSTORE_PASSWORD",
        "keyAlias" to "UNIVER_KEY_ALIAS",
        "keyPassword" to "UNIVER_KEY_PASSWORD",
    )
    if (envNames.all { System.getenv(it.second)?.isNotBlank() == true }) {
        return Properties().apply { envNames.forEach { setProperty(it.first, System.getenv(it.second)) } }
    }
    val file = System.getenv("UNIVER_KEYSTORE_PROPERTIES")?.takeIf { it.isNotBlank() }?.let(::File)
        ?: File(System.getProperty("user.home"), ".univer-keys/keystore.properties")
    if (!file.isFile) return null
    val loaded = Properties().apply { file.inputStream().use { loaded -> load(loaded) } }
    val keys = listOf("storeFile", "storePassword", "keyAlias", "keyPassword")
    return loaded.takeIf { properties -> keys.all { properties.getProperty(it)?.isNotBlank() == true } }
}
val releaseSigning = releaseSigningProperties()

android {
    // kotlinx-coroutines-debug metadata: unused by the app.
    packaging { resources { excludes += "DebugProbesKt.bin" } }
    namespace = "com.univerflow.kaznu"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "com.univerflow.kaznu"
        minSdk = 24
        targetSdk = 37
        versionCode = 32
        versionName = "2.6.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    // The app speaks Russian (default), Kazakh and English; libraries' other translations would only add ~0.5 MB.
    androidResources {
        localeFilters += listOf("ru", "kk", "en")
    }

    signingConfigs {
        if (releaseSigning != null) create("release") {
            storeFile = rootProject.file(releaseSigning.getProperty("storeFile"))
            storePassword = releaseSigning.getProperty("storePassword")
            keyAlias = releaseSigning.getProperty("keyAlias")
            keyPassword = releaseSigning.getProperty("keyPassword")
            // v3 lets a later key change keep updates working on Android 9+ (apksigner rotate).
            enableV3Signing = true
        }
    }

    buildTypes {
        release {
            // R8 code and resource optimization; keep rules live in src/main/keepRules.
            optimization {
                enable = true
            }
            signingConfig = signingConfigs.findByName("release")
        }
        // The release build (R8 and all) signed with the debug key: it installs over a debug build with
        // `adb install -r` and keeps the app's data, so release-only behaviour is checked on a configured emulator.
        create("qa") {
            initWith(getByName("release"))
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += listOf("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { viewBinding = true }
    bundle { language { enableSplit = false } }
}

dependencies {
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.core.ktx)
    implementation(libs.material)
    implementation(libs.androidx.lifecycle.runtime)
    implementation(libs.androidx.lifecycle.viewmodel)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.androidx.webkit)
    implementation(libs.androidx.biometric)
    implementation(libs.androidx.swiperefreshlayout)
    testImplementation(libs.junit)
    testImplementation(libs.org.json)
    testImplementation(libs.kotlinx.coroutines.test)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
}
