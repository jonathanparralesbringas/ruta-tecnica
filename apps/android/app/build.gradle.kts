import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

// Datos del proyecto de Supabase: se leen de supabase.properties (fuera de git).
// La llave es la "publishable" (pública por diseño); la protección real es RLS en la base de datos.
val supabase = Properties().apply {
    val archivo = rootProject.file("supabase.properties")
    if (archivo.exists()) archivo.inputStream().use { load(it) }
}

// Número de sprint que se escribe en el nombre del APK de prueba: ./gradlew apkDePrueba -Psprint=2
val sprint = (findProperty("sprint") as String?) ?: "2"

android {
    namespace = "pe.rutatecnica.app"
    compileSdk {
        version = release(37) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        applicationId = "pe.rutatecnica.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 10
        versionName = "0.10.0-sprint$sprint"

        buildConfigField("String", "SUPABASE_URL", "\"${supabase.getProperty("supabase.url", "").trim()}\"")
        buildConfigField("String", "SUPABASE_CLAVE", "\"${supabase.getProperty("supabase.clave", "").trim()}\"")
    }

    buildTypes {
        release {
            optimization {
                enable = false
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.security.crypto)
    implementation(libs.androidx.work.runtime)
    implementation(libs.okhttp)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.kotlinx.coroutines.android)
    debugImplementation(libs.androidx.compose.ui.tooling)
    testImplementation(libs.junit)
    testImplementation(libs.okhttp.mockwebserver)
    testImplementation(libs.kotlinx.coroutines.test)
}

// US-052: un solo comando deja un APK instalable en <proyecto>/apk/ para probar en un teléfono real.
tasks.register<Copy>("apkDePrueba") {
    group = "distribution"
    description = "Compila el APK de depuración y lo copia a la carpeta apk/ con el número de sprint."
    dependsOn("assembleDebug")
    from(layout.buildDirectory.file("outputs/apk/debug/app-debug.apk"))
    into(rootProject.file("../../apk"))
    rename("app-debug.apk", "ruta-tecnica-sprint$sprint-debug.apk")
}
