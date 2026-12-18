plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.cardmanager.cardscanner"
    compileSdk = 36

    defaultConfig {
        minSdk = 24
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    kotlinOptions {
        jvmTarget = "1.8"
    }
}

// versions des dépendances figées dans gradle.lockfile ; régénéré depuis
// l'onglet Actions (Release → Run workflow → « Gradle lockfiles ») quand Tauri
// ou une dépendance du plugin change
dependencyLocking {
    lockAllConfigurations()
}

dependencies {
    // modèles embarqués dans l'APK : fonctionnent hors ligne, sans Play
    // Services. Latin (numéros, codes, cartes occidentales) ; japonais,
    // coréen et chinois (~4 Mo chacun) : ils lisent aussi le latin
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1")
    implementation("com.google.mlkit:text-recognition-korean:16.0.1")
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    implementation(project(":tauri-android"))
}
